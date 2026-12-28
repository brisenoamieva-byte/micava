import { describe, expect, it, vi } from "vitest";
import * as XLSX from "xlsx";
import {
  csvTemplateContent,
  fileToImportCsvText,
  importWinesFromCsv,
  parseCsvText,
} from "@/lib/import-cellar-csv";

describe("parseCsvText", () => {
  it("keeps commas, escaped quotes and newlines inside quoted fields", () => {
    const text = [
      'name,notes',
      '"Viña Tondonia, Reserva","Dijo ""wow"", luego ""más"""',
      '"Multi',
      'línea",x',
    ].join("\n");
    expect(parseCsvText(text)).toEqual([
      ["name", "notes"],
      ["Viña Tondonia, Reserva", 'Dijo "wow", luego "más"'],
      ["Multi\nlínea", "x"],
    ]);
  });

  it("strips a leading BOM and handles CRLF line endings", () => {
    expect(parseCsvText("\uFEFFname,price\r\nA,1\r\nB,2\r\n")).toEqual([
      ["name", "price"],
      ["A", "1"],
      ["B", "2"],
    ]);
  });

  it("drops blank lines and keeps empty cells", () => {
    expect(parseCsvText("a,b,c\n\n , \n1,,3\n,,\n")).toEqual([
      ["a", "b", "c"],
      ["1", "", "3"],
    ]);
  });

  it("parses a final row without trailing newline", () => {
    expect(parseCsvText("a,b\n1,2")).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
  });
});

describe("importWinesFromCsv — headers", () => {
  it("maps English headers into drafts with defaults for missing columns", () => {
    const res = importWinesFromCsv("name,winery,vintage,price\nMalbec,Catena,2019,650\n");
    expect(res.errors).toEqual([]);
    expect(res.totalRows).toBe(1);
    expect(res.headers).toEqual(["name", "winery", "vintage", "price"]);
    expect(res.ok).toEqual([
      {
        row: 2,
        draft: {
          name: "Malbec",
          winery: "Catena",
          country: "México",
          region: "",
          type: "Tinto",
          grape: "",
          aging: "",
          vintage: 2019,
          vivino: null,
          price: 650,
          purchasePrice: null,
          cellarId: null,
          location: "",
        },
      },
    ]);
  });

  it("accepts Spanish aliases case-, accent- and separator-insensitively", () => {
    const csv = [
      "\uFEFFNombre,Bodega,País,Región,Tipo,Uva,Crianza,Añada,Precio,Compré en,Ubicación",
      "Alberdi,La Rioja Alta,spain,Rioja,red,Tempranillo,Reserva,2019,650,480,11f",
    ].join("\r\n");
    const res = importWinesFromCsv(csv);
    expect(res.errors).toEqual([]);
    expect(res.ok[0]!.draft).toEqual({
      name: "Alberdi",
      winery: "La Rioja Alta",
      country: "España",
      region: "Rioja",
      type: "Tinto",
      grape: "Tempranillo",
      aging: "Reserva",
      vintage: 2019,
      vivino: null,
      price: 650,
      purchasePrice: 480,
      cellarId: null,
      location: "11f",
    });
  });

  it("recognizes other aliases (vino, productor, año, purchase_price, color)", () => {
    const res = importWinesFromCsv(
      "Vino,Productor,Año,purchase_price,Color\nCava Brut,Codorníu,2021,300,espumoso\n"
    );
    expect(res.ok[0]!.draft).toMatchObject({
      name: "Cava Brut",
      winery: "Codorníu",
      vintage: 2021,
      purchasePrice: 300,
      type: "Espumoso",
    });
  });

  it("ignores unknown and skip columns (id, cavatale_rating)", () => {
    const res = importWinesFromCsv(
      "id,name,cavatale_rating,cavataleRating,favorite\nabc,Vino,4.5,4.5,yes\n"
    );
    expect(res.errors).toEqual([]);
    expect(res.ok[0]!.draft.name).toBe("Vino");
    expect(res.ok[0]!.draft).not.toHaveProperty("favorite");
  });

  it("rejects a file without a name column", () => {
    const res = importWinesFromCsv("winery,price\nCatena,100\nZuccardi,200\n");
    expect(res.ok).toEqual([]);
    expect(res.totalRows).toBe(2);
    expect(res.errors).toEqual([
      expect.objectContaining({ row: 1, column: "name" }),
    ]);
  });

  it("rejects an empty or header-only file", () => {
    for (const text of ["", "\uFEFF", "name,winery\n", "\n\n"]) {
      const res = importWinesFromCsv(text);
      expect(res.ok, JSON.stringify(text)).toEqual([]);
      expect(res.totalRows).toBe(0);
      expect(res.errors).toHaveLength(1);
      expect(res.errors[0]!.row).toBe(1);
    }
  });
});

describe("importWinesFromCsv — row validation", () => {
  it("reports rows without a name and skips them", () => {
    const res = importWinesFromCsv("name,winery\nA,X\n   ,Y\nC,Z\n");
    expect(res.ok.map((r) => [r.row, r.draft.name])).toEqual([
      [2, "A"],
      [4, "C"],
    ]);
    expect(res.errors).toEqual([
      { row: 3, column: "name", message: "Falta el nombre del vino." },
    ]);
    expect(res.totalRows).toBe(3);
  });

  it("reports bad numbers per column but still imports the row with nulls", () => {
    const res = importWinesFromCsv(
      "name,vintage,price,purchase_price\nVino,abc,caro,n/a\n"
    );
    expect(res.errors.map((e) => [e.row, e.column])).toEqual([
      [2, "vintage"],
      [2, "price"],
      [2, "purchase_price"],
    ]);
    expect(res.errors[0]!.message).toContain("abc");
    expect(res.ok).toHaveLength(1);
    expect(res.ok[0]!.draft).toMatchObject({
      name: "Vino",
      vintage: null,
      price: null,
      purchasePrice: null,
    });
  });

  it("parses currency symbols, thousand separators and decimal commas", () => {
    const csv = [
      "name,price,purchase_price,vintage,vivino",
      'A,"$1,250",MXN 480,2019,"4,2"',
      'B,"1,250,000 USD",€ 12.4,2018.6,3.9',
      'C,"12,6",,,n/a',
    ].join("\n");
    const res = importWinesFromCsv(csv);
    expect(res.errors).toEqual([]);
    const drafts = res.ok.map((r) => r.draft);
    expect(drafts.map((d) => [d.price, d.purchasePrice, d.vintage, d.vivino])).toEqual([
      [1250, 480, 2019, 4.2],
      [1250000, 12, 2019, 3.9],
      [13, null, null, null],
    ]);
  });

  it("tolerates short rows and extra trailing cells", () => {
    const res = importWinesFromCsv("name,winery,price\nSolo\nMucho,B,10,extra,cells\n");
    expect(res.errors).toEqual([]);
    expect(res.ok.map((r) => r.draft)).toEqual([
      expect.objectContaining({ name: "Solo", winery: "", price: null }),
      expect.objectContaining({ name: "Mucho", winery: "B", price: 10 }),
    ]);
  });

  it("trims cells and keeps the default country when the cell is empty", () => {
    const res = importWinesFromCsv("name,country\n  Vino  ,\nOtro,Narnia\n");
    expect(res.ok.map((r) => [r.draft.name, r.draft.country])).toEqual([
      ["Vino", "México"],
      ["Otro", "Otro"],
    ]);
  });

  it("numbers rows by non-blank records (header = 1), not by physical file lines", () => {
    const res = importWinesFromCsv('name,vintage,notes\n\nA,abc,\n"B",2020,"line 1\nline 2"\n,2019,\n');
    expect(res.errors).toEqual([
      expect.objectContaining({ row: 2, column: "vintage" }),
      expect.objectContaining({ row: 4, column: "name" }),
    ]);
    expect(res.ok.map((r) => [r.row, r.draft.name])).toEqual([
      [2, "A"],
      [3, "B"],
    ]);
  });
});

describe("importWinesFromCsv — location and cellar", () => {
  it("combines x/y columns into a slot and honors 'abajo'", () => {
    const res = importWinesFromCsv(
      "name,col,fila,slot\nA,11,f,\nB,abajo,,\nC,3,a,7B\nD,,,ABAJO\n",
      { defaultCellarId: "c1" }
    );
    expect(res.ok.map((r) => [r.draft.name, r.draft.location, r.draft.cellarId])).toEqual([
      ["A", "11F", "c1"],
      ["B", "abajo", null],
      ["C", "7B", "c1"], // explicit slot wins over x/y
      ["D", "abajo", null],
    ]);
  });

  it("resolves the mueble column through resolveCellarId", () => {
    const resolveCellarId = vi.fn((name: string) => (name === "Grande" ? "u1" : null));
    const res = importWinesFromCsv(
      "name,mueble,slot\nA,Grande,2C\nB,Fantasma,4D\nC,Fantasma,abajo\n",
      { resolveCellarId, defaultCellarId: "c1" }
    );
    expect(resolveCellarId).toHaveBeenCalledWith("Grande");
    expect(res.ok.map((r) => [r.draft.name, r.draft.location, r.draft.cellarId])).toEqual([
      ["A", "2C", "u1"],
      ["B", "", null],
      ["C", "abajo", null],
    ]);
    expect(res.errors.map((e) => [e.row, e.column])).toEqual([
      [3, "mueble"],
      [4, "mueble"],
    ]);
  });

  it("keeps an explicit cellarId column over the default", () => {
    const res = importWinesFromCsv("name,cellarId,slot\nA,u9,1A\nB,,1B\n", {
      defaultCellarId: "c1",
    });
    expect(res.ok.map((r) => r.draft.cellarId)).toEqual(["u9", "c1"]);
  });
});

describe("template round-trip", () => {
  it("imports its own downloadable CSV template", () => {
    const template = csvTemplateContent();
    expect(template.startsWith("\uFEFF")).toBe(true);
    const res = importWinesFromCsv(template);
    expect(res.errors).toEqual([]);
    expect(res.ok).toHaveLength(1);
    expect(res.ok[0]!.draft).toEqual({
      name: "Viña Alberdi",
      winery: "La Rioja Alta",
      country: "España",
      region: "Rioja",
      type: "Tinto",
      grape: "Tempranillo",
      aging: "Reserva",
      vintage: 2019,
      vivino: null,
      price: 650,
      purchasePrice: 480,
      cellarId: null,
      location: "11F",
    });
  });
});

describe("fileToImportCsvText", () => {
  it("returns CSV files as text", async () => {
    const file = new File(["name\nVino\n"], "cava.csv", { type: "text/csv" });
    await expect(fileToImportCsvText(file)).resolves.toBe("name\nVino\n");
  });

  it("converts the first sheet of an .xlsx workbook to importable CSV", async () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.aoa_to_sheet([
        ["Nombre", "Precio"],
        ["Vino, con coma", 450],
      ]),
      "Cava"
    );
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["ignored"]]), "Otra");
    const buf = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
    const file = new File([buf], "cava.XLSX");
    const text = await fileToImportCsvText(file);
    const res = importWinesFromCsv(text);
    expect(res.errors).toEqual([]);
    expect(res.ok.map((r) => [r.draft.name, r.draft.price])).toEqual([["Vino, con coma", 450]]);
  });
});
