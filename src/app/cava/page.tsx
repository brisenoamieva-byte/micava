"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { BrandMark } from "@/components/BrandMark";
import { CurrencySwitcher } from "@/components/CurrencySwitcher";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { CellarMap } from "@/components/CellarMap";
import { CellarQuickActions } from "@/components/CellarQuickActions";
import { CellarUnitsBar } from "@/components/CellarUnitsBar";
import { DepartTasteModal } from "@/components/DepartTasteModal";
import { DisplayNameEditor } from "@/components/DisplayNameEditor";
import { EncuentroModal } from "@/components/EncuentroModal";
import { FoodPairModal } from "@/components/FoodPairModal";
import { FiltersBar } from "@/components/FiltersBar";
import { FirstRunGuide } from "@/components/FirstRunGuide";
import { ImportCsvModal } from "@/components/ImportCsvModal";
import { InstallAppHint } from "@/components/InstallAppHint";
import { InviteClubCard } from "@/components/InviteClubCard";
import { MoveWineSheet } from "@/components/MoveWineSheet";
import { OpenTonightStrip } from "@/components/OpenTonightStrip";
import { ResizableDesktopPanels } from "@/components/ResizableDesktopPanels";
import { ShareCavaModal } from "@/components/ShareCavaModal";
import { StatsDashboard } from "@/components/StatsDashboard";
import { WineDetail } from "@/components/WineDetail";
import { WineFormModal } from "@/components/WineFormModal";
import { SelectedBottleBar } from "@/components/SelectedBottleBar";
import { WineList } from "@/components/WineList";
import { DeleteAccountModal } from "@/components/DeleteAccountModal";
import { WriteCavataleModal } from "@/components/WriteCavataleModal";
import { useCellar, wineToDraft } from "@/lib/cellar-store";
import { useAuth } from "@/lib/auth-store";
import { downloadWinesXlsx } from "@/lib/export-cellar";
import { useT, useLocale } from "@/lib/i18n";
import { useMoney } from "@/lib/money-provider";
import { uploadLabelImage } from "@/lib/label-image";
import { uniqueWinesByIdentity } from "@/lib/analytics";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { track } from "@/lib/telemetry";
import { clearTryPending, readTryPending } from "@/lib/try-demo";
import { useLocalStorage, useLocationSearch } from "@/lib/use-browser-state";
import type {
  DepartAction,
  DepartExtras,
  Filters,
  Wine,
  WineDraft,
} from "@/lib/types";
import type { KimiResearch } from "@/lib/kimi-research";
import {
  cellarStats,
  filterWines,
  formatCavataleRating,
  getEmptySlots,
  getWineBySlot,
} from "@/lib/wines";
import { clientCountryCodeHint } from "@/lib/market-geo";

const initialFilters: Filters = {
  query: "",
  country: "",
  type: "",
  grape: "",
  drinkMoment: "",
  minCavatale: null,
  maxCavatale: null,
  minPrice: null,
  maxPrice: null,
  sort: "cavatale-desc",
};

type MobilePanel = "mapa" | "lista" | "detalle";
type AppMode = "cava" | "stats";

const STORY_HINT_KEY = "micava.story.hint.v1";
const SHARE_NUDGE_KEY = "micava.share.nudge.v1";

function formatCloudNotice(
  message: string,
  t: (key: string, params?: Record<string, string | number>) => string
): string {
  if (message === "cloud-saved") return t("cava.cloudSaved");
  if (message === "cloud-change") return t("cava.cloudChangeSaved");
  if (message === "cloud-log") return t("cava.cloudLogSaved");
  const split = message.indexOf("\n");
  const code = split === -1 ? message : message.slice(0, split);
  const detail = (split === -1 ? "" : message.slice(split + 1)).trim();
  if (code === "cloud-save-failed") return t("cava.cloudSaveFailed", { detail });
  if (code === "cloud-delete-failed") {
    return t("cava.cloudDeleteFailed", { detail });
  }
  if (code === "cloud-history-failed") {
    return t("cava.cloudHistoryFailed", { detail });
  }
  if (code === "cloud-log-failed") return t("cava.cloudLogFailed", { detail });
  return message;
}

export default function CavaPage() {
  const {
    wines,
    history,
    ready,
    canImportLocal,
    cellars,
    activeCellar,
    activeCellarId,
    setActiveCellarId,
    addCellarUnit,
    updateCellarUnit,
    deleteCellarUnit,
    addWineConfirmed,
    addWines,
    updateWine,
    saveKimiResearch,
    saveMarketRefresh,
    saveKimiUserNote,
    setLabelImageUrl,
    applyKimiResearch,
    saveVerifiedPrice,
    moveWine,
    placeWinesBatch,
    departWine,
    saveEncounter,
    resetCellar,
    importLocalCellar,
    dismissImportOffer,
    syncError,
    clearSyncError,
    syncOk,
    clearSyncOk,
    isOnline,
  } = useCellar();
  const { signOut, user, configured, ready: authReady } = useAuth();
  const t = useT();
  const { locale } = useLocale();
  const { priceOf, display } = useMoney();
  const [filters, setFilters] = useState<Filters>(initialFilters);
  const [tryPendingDismissed, setTryPendingDismissed] = useState(false);
  const [pickedId, setSelectedId] = useState<string | null>(null);
  const [mobilePanel, setMobilePanel] = useState<MobilePanel>("lista");
  const [mode, setMode] = useState<AppMode>("cava");
  /** Where to return after leaving Detalle (mapa vs lista). */
  const [detailReturn, setDetailReturn] = useState<MobilePanel>("lista");
  const [formOpen, setFormOpen] = useState(false);
  const [formSlot, setFormSlot] = useState("");
  const [formInitialStep, setFormInitialStep] = useState<"pick" | "form">(
    "pick"
  );
  const [formPrefill, setFormPrefill] = useState<WineDraft | null>(null);
  const [formLabelImage, setFormLabelImage] = useState<string | null>(null);
  /** Bottle tapped on the phone map — not the auto-selected first wine. */
  const [mapPickId, setMapPickId] = useState<string | null>(null);
  const [encuentroOpen, setEncuentroOpen] = useState(false);
  const [encuentroPrefill, setEncuentroPrefill] = useState<WineDraft | null>(
    null
  );
  const [foodPairOpen, setFoodPairOpen] = useState(false);
  const [importCsvOpen, setImportCsvOpen] = useState(false);
  const [editing, setEditing] = useState<Wine | null>(null);
  const [departWineTarget, setDepartWineTarget] = useState<Wine | null>(null);
  const [departAction, setDepartAction] = useState<DepartAction>("opened");
  const [movingWineId, setMovingWineId] = useState<string | null>(null);
  const [moveSheetWine, setMoveSheetWine] = useState<Wine | null>(null);
  const [inviteClubOpen, setInviteClubOpen] = useState(false);
  const [storyHintStored, setStoryHintStored] = useLocalStorage(STORY_HINT_KEY);
  const storyHintDismissed = storyHintStored === "1";
  const [showHowTo, setShowHowTo] = useState(false);
  const [shareCavaOpen, setShareCavaOpen] = useState(false);
  const [writeOpen, setWriteOpen] = useState(false);
  const [deleteAccountOpen, setDeleteAccountOpen] = useState(false);
  const [shareNudgeStored, setShareNudgeStored] = useLocalStorage(SHARE_NUDGE_KEY);
  /** Hidden until storage is read, so the nudge never flashes. */
  const shareNudgeDismissed =
    shareNudgeStored === undefined || shareNudgeStored === "1";
  const [clearing, setClearing] = useState(false);
  const [addedToast, setAddedToast] = useState<string | null>(null);
  const [locateTargetId, setLocateTargetId] = useState<string | null>(null);
  const pendingStoryRef = useRef<KimiResearch | null>(null);
  const [formStoryPreview, setFormStoryPreview] = useState<KimiResearch | null>(
    null
  );
  const [locateToken, setLocateToken] = useState(0);
  const [locateToast, setLocateToast] = useState<string | null>(null);
  /** After CSV/Excel import: ids still waiting for a map slot. */
  const [importPlaceIds, setImportPlaceIds] = useState<string[]>([]);
  const moreMenuRef = useRef<HTMLDetailsElement>(null);
  const addedToastTimerRef = useRef<number | null>(null);
  const locateToastTimerRef = useRef<number | null>(null);
  const importPlaceContinueRef = useRef(false);
  const skipSearchToastRef = useRef(false);
  const lastSearchToastKeyRef = useRef("");
  const searchQueryApplied = useRef("");

  function closeMoreMenu() {
    if (moreMenuRef.current) moreMenuRef.current.open = false;
  }

  useEffect(() => {
    function onPointerDown(event: PointerEvent) {
      const menu = moreMenuRef.current;
      if (!menu?.open) return;
      if (event.target instanceof Node && menu.contains(event.target)) return;
      menu.open = false;
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, []);

  async function handleVaciarCava() {
    if (clearing) return;
    if (!confirm(t("cava.clearConfirm"))) {
      return;
    }
    setClearing(true);
    try {
      await resetCellar();
    } finally {
      setClearing(false);
    }
  }

  const search = useLocationSearch();
  const [appliedSearch, setAppliedSearch] = useState("");
  if (search !== appliedSearch) {
    setAppliedSearch(search);
    const params = new URLSearchParams(search);
    if (params.get("mode") === "stats" || params.get("focus") === "open-tonight") {
      setMode("stats");
    }
  }

  /** Open club: mint the personal invite code without blocking the cellar. */
  useEffect(() => {
    if (!authReady) return;
    if (!user || !configured || !isSupabaseConfigured()) return;
    void (async () => {
      try {
        const supabase = createClient();
        await supabase.rpc("ensure_my_invite_code");
      } catch {
        /* optional — the cellar stays open */
      }
    })();
  }, [authReady, user, configured]);

  useEffect(() => {
    if (!ready || mode !== "stats") return;
    try {
      if (typeof window === "undefined") return;
      const params = new URLSearchParams(window.location.search);
      if (params.get("focus") !== "open-tonight") return;
      const timer = window.setTimeout(() => {
        document
          .getElementById("open-tonight")
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 180);
      return () => window.clearTimeout(timer);
    } catch {
      return;
    }
  }, [ready, mode, wines.length]);

  function dismissStoryHint() {
    setStoryHintStored("1");
  }

  function dismissShareNudge() {
    setShareNudgeStored("1");
  }

  function openShareCava() {
    dismissShareNudge();
    setShareCavaOpen(true);
  }

  /** The tapped bottle, or the first one while nothing valid is picked. */
  const selectedId =
    pickedId && wines.some((w) => w.id === pickedId)
      ? pickedId
      : (wines[0]?.id ?? null);

  const visible = useMemo(
    () => filterWines(wines, filters, priceOf),
    [wines, filters, priceOf]
  );
  const priceDisplayRef = useRef(display);
  useEffect(() => {
    if (priceDisplayRef.current === display) return;
    priceDisplayRef.current = display;
    setFilters((prev) =>
      prev.minPrice == null && prev.maxPrice == null
        ? prev
        : { ...prev, minPrice: null, maxPrice: null }
    );
  }, [display]);
  const highlightedIds = useMemo(
    () => new Set(visible.map((w) => w.id)),
    [visible]
  );
  const searchFocusWineId = useMemo(() => {
    const q = filters.query.trim();
    if (!q || visible.length === 0) return null;
    return visible[0]?.id ?? null;
  }, [filters.query, visible]);

  const mapFocusWineId = locateTargetId ?? searchFocusWineId;

  function showFoundToast(wine: Wine) {
    const mueble =
      wine.cellarId != null
        ? cellars.find((c) => c.id === wine.cellarId)?.name
        : null;
    const where =
      !wine.slot || wine.slot === "abajo"
        ? t("cava.foundBelow")
        : mueble
          ? `${mueble} · ${wine.slot}`
          : wine.slot;
    if (locateToastTimerRef.current) {
      window.clearTimeout(locateToastTimerRef.current);
    }
    setLocateToast(t("cava.foundOnMap", { where }));
    locateToastTimerRef.current = window.setTimeout(() => {
      setLocateToast(null);
      locateToastTimerRef.current = null;
    }, 4200);
  }

  function locateWineOnMap(wine: Wine) {
    skipSearchToastRef.current = true;
    setMode("cava");
    setMobilePanel("mapa");
    setDetailReturn("mapa");
    setSelectedId(wine.id);
    setMapPickId(wine.id);
    if (wine.cellarId) setActiveCellarId(wine.cellarId);
    setFilters((prev) => ({
      ...prev,
      query: wine.name,
    }));
    setLocateTargetId(wine.id);
    setLocateToken((n) => n + 1);
    showFoundToast(wine);
  }

  // Search jumps to a match once per query. It must not replace a bottle
  // the person already tapped (that was removing the wrong one).
  useEffect(() => {
    const q = filters.query.trim();
    if (!q) {
      if (searchQueryApplied.current) {
        searchQueryApplied.current = "";
        setLocateTargetId(null);
      }
      lastSearchToastKeyRef.current = "";
      return;
    }
    if (visible.length === 0) return;
    if (searchQueryApplied.current === q) return;
    searchQueryApplied.current = q;
    const first = visible[0];
    if (first?.cellarId && first.cellarId !== activeCellarId) {
      setActiveCellarId(first.cellarId);
    }
    if (visible.length === 1 && !visible.some((w) => w.id === selectedId)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- once per query (ref-guarded); later taps must win, so it can't be derived
      setSelectedId(first.id);
    }

    if (skipSearchToastRef.current) {
      skipSearchToastRef.current = false;
      lastSearchToastKeyRef.current = first.id;
      return;
    }
    if (q.length < 2) return;
    if (lastSearchToastKeyRef.current === first.id) return;
    lastSearchToastKeyRef.current = first.id;
    showFoundToast(first);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- toast on search focus change only
  }, [filters.query, visible, activeCellarId, setActiveCellarId, selectedId]);

  const selected = selectedId
    ? (wines.find((w) => w.id === selectedId) ?? null)
    : null;
  const mapPick = mapPickId
    ? (wines.find((w) => w.id === mapPickId) ?? null)
    : null;

  const selectedHasStory = Boolean(
    selected?.kimiSummary ||
      selected?.kimiCuriosity ||
      selected?.kimiTalkHook
  );

  /** One-shot next step after the first bottle; not every session forever. */
  const showStoryNext =
    ready &&
    wines.length === 1 &&
    !storyHintDismissed &&
    Boolean(selected) &&
    !selectedHasStory;

  /** Soft prompt once the cava has a few bottles — share stays in Más / nudge. */
  const showShareNudge =
    ready &&
    Boolean(user) &&
    wines.length >= 3 &&
    !shareNudgeDismissed &&
    !showStoryNext;

  // Persist dismissal once they already have a story for the focus wine.
  useEffect(() => {
    if (!selectedHasStory || storyHintStored !== null) return;
    setStoryHintStored("1");
  }, [selectedHasStory, storyHintStored, setStoryHintStored]);

  const stats = cellarStats(visible, {
    cols: activeCellar?.cols,
    rows: activeCellar?.rows,
    cellarId: activeCellar?.id ?? null,
  });

  const firstEmptyInActive = useMemo(() => {
    if (!activeCellar) return null;
    return (
      getEmptySlots(
        wines,
        activeCellar.cols,
        activeCellar.rows,
        activeCellar.id
      )[0] ?? null
    );
  }, [activeCellar, wines]);

  function selectWine(
    wine: Wine,
    goToDetail = false,
    from: MobilePanel = "lista"
  ) {
    setSelectedId(wine.id);
    setMode("cava");
    if (wine.cellarId) setActiveCellarId(wine.cellarId);
    if (goToDetail) {
      setDetailReturn(from);
      setMobilePanel("detalle");
      window.requestAnimationFrame(() => {
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    }
  }

  function leaveDetail() {
    setMobilePanel(detailReturn);
  }

  function openAdd(
    slot = "",
    opts?: {
      step?: "pick" | "form";
      prefill?: WineDraft | null;
      labelImageDataUrl?: string | null;
    }
  ) {
    pendingStoryRef.current = null;
    setFormStoryPreview(null);
    setEditing(null);
    setFormSlot(slot);
    setFormInitialStep(opts?.step ?? "pick");
    setFormPrefill(opts?.prefill ?? null);
    setFormLabelImage(opts?.labelImageDataUrl ?? null);
    setFormOpen(true);
    setMode("cava");
  }

  function openEncuentro(prefill: WineDraft | null = null) {
    setEncuentroPrefill(prefill);
    setEncuentroOpen(true);
  }

  function handleMoveWine(wineId: string, targetLocation: string) {
    moveWine(wineId, targetLocation, activeCellarId);
  }

  function handlePlaceMovingWine(slot: string) {
    if (!movingWineId) return;
    const destCellar = slot === "abajo" || !slot ? null : activeCellarId;
    if (slot && slot !== "abajo") {
      const occupant = getWineBySlot(wines, slot, destCellar);
      if (occupant && occupant.id !== movingWineId) {
        const moving = wines.find((w) => w.id === movingWineId);
        const ok = window.confirm(
          t("cava.swapConfirm", {
            slot,
            to: occupant.name,
            from: moving?.name ?? t("common.bottle"),
          })
        );
        if (!ok) return;
      }
    }
    moveWine(movingWineId, slot, destCellar);
    setMapPickId(movingWineId);
    setMovingWineId(null);
  }

  function wineNeedsMapSlot(w: Wine): boolean {
    return !w.slot || w.slot === "abajo";
  }

  function openImportPlaceSheet(ids: string[]) {
    const next = ids
      .map((id) => wines.find((w) => w.id === id))
      .find((w): w is Wine => Boolean(w && wineNeedsMapSlot(w)));
    if (!next) {
      setImportPlaceIds([]);
      return;
    }
    setMode("cava");
    setMobilePanel("mapa");
    setDetailReturn("mapa");
    setSelectedId(next.id);
    if (next.cellarId) setActiveCellarId(next.cellarId);
    else if (activeCellarId) {
      /* keep current mueble for empty slots */
    } else if (cellars[0]) {
      setActiveCellarId(cellars[0].id);
    }
    setMoveSheetWine(next);
  }

  /** Fill free slots across furniture in one tap (import leftovers). */
  function autoPlaceImportedBottles() {
    importPlaceContinueRef.current = false;
    setMoveSheetWine(null);

    const pending = importPlaceIds
      .map((id) => wines.find((w) => w.id === id))
      .filter((w): w is Wine => Boolean(w && wineNeedsMapSlot(w)));
    if (!pending.length) {
      setImportPlaceIds([]);
      return;
    }

    const units = [
      ...(activeCellar ? [activeCellar] : []),
      ...cellars.filter((c) => !activeCellar || c.id !== activeCellar.id),
    ];
    const placements: Array<{
      wineId: string;
      location: string;
      cellarId: string | null;
    }> = [];
    let i = 0;
    for (const unit of units) {
      if (i >= pending.length) break;
      const free = getEmptySlots(wines, unit.cols, unit.rows, unit.id);
      for (const slot of free) {
        if (i >= pending.length) break;
        placements.push({
          wineId: pending[i].id,
          location: slot,
          cellarId: unit.id,
        });
        i += 1;
      }
    }

    if (!placements.length) {
      if (addedToastTimerRef.current) {
        window.clearTimeout(addedToastTimerRef.current);
      }
      setAddedToast(t("importCsv.placeBulkNoSlots"));
      addedToastTimerRef.current = window.setTimeout(() => {
        setAddedToast(null);
        addedToastTimerRef.current = null;
      }, 4500);
      return;
    }

    const placed = placeWinesBatch(placements);
    const placedIds = new Set(placements.map((p) => p.wineId));
    const left = importPlaceIds.filter((id) => !placedIds.has(id));
    setImportPlaceIds(left);
    setMode("cava");
    setMobilePanel("mapa");
    setDetailReturn("mapa");
    if (placements[0]?.cellarId) setActiveCellarId(placements[0].cellarId);
    if (placements[0]) setSelectedId(placements[0].wineId);

    if (addedToastTimerRef.current) {
      window.clearTimeout(addedToastTimerRef.current);
    }
    setAddedToast(
      left.length > 0
        ? t("importCsv.placeBulkPartial", {
            placed,
            left: left.length,
          })
        : t("importCsv.placeBulkDone", { count: placed })
    );
    addedToastTimerRef.current = window.setTimeout(() => {
      setAddedToast(null);
      addedToastTimerRef.current = null;
    }, 4500);
  }

  function handleMoveSheetConfirm(
    targetLocation: string,
    targetCellarId: string | null
  ) {
    if (!moveSheetWine) return;
    const placedId = moveSheetWine.id;
    moveWine(placedId, targetLocation, targetCellarId);
    if (targetCellarId) setActiveCellarId(targetCellarId);
    setSelectedId(placedId);
    setMoveSheetWine(null);
    setMovingWineId(null);
    if (
      importPlaceIds.includes(placedId) &&
      targetLocation &&
      targetLocation !== "abajo"
    ) {
      const left = importPlaceIds.filter((id) => id !== placedId);
      setImportPlaceIds(left);
      if (left.length > 0) {
        importPlaceContinueRef.current = true;
      }
    }
  }

  useEffect(() => {
    if (!importPlaceContinueRef.current) return;
    if (moveSheetWine) return;
    if (importPlaceIds.length === 0) {
      importPlaceContinueRef.current = false;
      return;
    }
    importPlaceContinueRef.current = false;
    const timer = window.setTimeout(() => {
      openImportPlaceSheet(importPlaceIds);
    }, 220);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only chain after a successful place
  }, [importPlaceIds, moveSheetWine, wines]);

  function openEdit(wine: Wine) {
    setEditing(wine);
    setFormSlot("");
    setFormOpen(true);
    setMobilePanel("detalle");
  }

  function handleDepart(
    wine: Wine,
    action: DepartAction,
    extras?: DepartExtras
  ) {
    departWine(wine.id, action, extras);
    setMapPickId((prev) => (prev === wine.id ? null : prev));
    setSelectedId((prev) => (prev === wine.id ? null : prev));
    setMobilePanel(detailReturn);
    setDepartWineTarget(null);
  }

  function openDepart(wine: Wine, action: DepartAction) {
    setDepartWineTarget(wine);
    setDepartAction(action);
  }

  function handleInviteFriend() {
    setInviteClubOpen(true);
  }

  const detailProps = {
    wine: selected,
    onBack: leaveDetail,
    backLabel:
      detailReturn === "mapa" ? t("cava.backToMap") : t("cava.backToList"),
    onEdit: openEdit,
    onRemove: (w: Wine) => openDepart(w, "removed"),
    placeName: selected?.cellarId
      ? (cellars.find((c) => c.id === selected.cellarId)?.name ?? null)
      : null,
    onOpened: (w: Wine) => openDepart(w, "opened"),
    onInviteFriend: () => {
      handleInviteFriend();
    },
    onSaveKimiResearch: (w: Wine, research: Parameters<typeof saveKimiResearch>[1]) =>
      saveKimiResearch(w.id, research),
    onSaveKimiUserNote: (w: Wine, note: string | null) =>
      saveKimiUserNote(w.id, note),
    onApplyKimiResearch: (
      w: Wine,
      fields: { vivino?: boolean; price?: boolean }
    ) => applyKimiResearch(w.id, fields),
    onSaveVerifiedPrice: (
      w: Wine,
      result: {
        amount: number;
        currency: string;
        source?: "local" | "international" | "research" | null;
        confidence?: "confirmed" | "likely" | "uncertain" | null;
        notes?: string | null;
      }
    ) => saveVerifiedPrice(w.id, result),
    onMove: (w: Wine) => {
      // From detail: open place sheet; for unplaced bottles, land on map behind it.
      if (!w.slot || w.slot === "abajo") {
        setMode("cava");
        setMobilePanel("mapa");
        setDetailReturn("mapa");
        setSelectedId(w.id);
        if (w.cellarId) setActiveCellarId(w.cellarId);
        else if (!activeCellarId && cellars[0]) {
          setActiveCellarId(cellars[0].id);
        }
      }
      setMoveSheetWine(w);
    },
    onLocate: (w: Wine) => locateWineOnMap(w),
  };

  async function refreshCellarPrices(targets: Wine[]): Promise<number> {
    const countryCode = clientCountryCodeHint();
    const unique = uniqueWinesByIdentity(targets);
    let updated = 0;
    let nextIndex = 0;
    const concurrency = 2;

    async function runOne(wine: Wine) {
      try {
        const res = await fetch("/api/verify-wine-price", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: wine.name,
            winery: wine.winery,
            country: wine.country,
            region: wine.region,
            type: wine.type,
            grape: wine.grape,
            aging: wine.aging,
            vintage: wine.vintage,
            ...(countryCode ? { countryCode } : {}),
          }),
        });
        if (!res.ok) return;
        const payload = (await res.json()) as {
          amount?: number | null;
          currency?: string | null;
          source?: "local" | "international" | "research" | null;
          confidence?: "confirmed" | "likely" | "uncertain" | null;
          notes?: string | null;
        };
        if (payload.amount == null || !payload.currency) return;
        saveVerifiedPrice(wine.id, {
          amount: payload.amount,
          currency: payload.currency,
          source: payload.source ?? null,
          confidence: payload.confidence ?? null,
          notes: payload.notes ?? null,
        });
        updated += 1;
      } catch {
        /* continue batch */
      }
    }

    async function worker() {
      while (true) {
        const i = nextIndex++;
        if (i >= unique.length) return;
        await runOne(unique[i]!);
      }
    }

    await Promise.all(
      Array.from({ length: Math.min(concurrency, unique.length) }, () =>
        worker()
      )
    );
    return updated;
  }

  async function refreshCellarMarket(
    targets: Wine[],
    opts: {
      signal: AbortSignal;
      onProgress: (p: { done: number; total: number }) => void;
    }
  ): Promise<{ updated: number; failed: number; cancelled: boolean }> {
    // Hard guarantee: never call the API twice for the same SKU.
    const uniqueTargets = uniqueWinesByIdentity(targets);
    const countryCode = clientCountryCodeHint();
    const total = uniqueTargets.length;
    let updated = 0;
    let failed = 0;
    let done = 0;
    let nextIndex = 0;
    const concurrency = 2;

    async function runOne(wine: Wine) {
      if (opts.signal.aborted) return;
      try {
        const res = await fetch("/api/research-wine", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            refreshMode: "market",
            name: wine.name,
            winery: wine.winery,
            country: wine.country,
            region: wine.region,
            type: wine.type,
            grape: wine.grape,
            aging: wine.aging,
            vintage: wine.vintage,
            vivino: wine.vivino,
            kimiVivino: wine.kimiVivino,
            cavataleRating: wine.cavataleRating,
            cavataleEvidence: wine.cavataleEvidence,
            price: wine.price,
            locale,
            ...(countryCode ? { countryCode } : {}),
          }),
          signal: opts.signal,
        });
        if (!res.ok) {
          failed += 1;
          return;
        }
        const payload = (await res.json()) as {
          research?: Pick<
            KimiResearch,
            | "cavataleRating"
            | "cavataleParts"
            | "cavataleEvidence"
            | "kimiVivino"
            | "kimiPrice"
            | "kimiPriceCurrency"
            | "kimiPriceSource"
            | "kimiPriceConfidence"
            | "kimiPriceNotes"
            | "kimiCheckedAt"
            | "kimiConfidence"
          >;
        };
        const research = payload.research;
        if (!research) {
          failed += 1;
          return;
        }
        // Fans out to every bottle with the same identity.
        saveMarketRefresh(wine.id, {
          cavataleRating: research.cavataleRating ?? null,
          cavataleParts: research.cavataleParts ?? null,
          cavataleEvidence: research.cavataleEvidence ?? null,
          kimiVivino: research.kimiVivino ?? null,
          kimiPrice: research.kimiPrice ?? null,
          kimiPriceCurrency: research.kimiPriceCurrency ?? null,
          kimiPriceSource: research.kimiPriceSource ?? null,
          kimiPriceConfidence: research.kimiPriceConfidence ?? null,
          kimiPriceNotes: research.kimiPriceNotes ?? null,
          kimiCheckedAt: research.kimiCheckedAt ?? new Date().toISOString(),
          kimiConfidence: research.kimiConfidence ?? null,
        });
        updated += 1;
      } catch (err) {
        if (opts.signal.aborted) return;
        if (err instanceof DOMException && err.name === "AbortError") return;
        failed += 1;
      } finally {
        done += 1;
        opts.onProgress({ done: Math.min(done, total), total });
      }
    }

    async function worker() {
      while (true) {
        if (opts.signal.aborted) return;
        const i = nextIndex++;
        if (i >= uniqueTargets.length) return;
        await runOne(uniqueTargets[i]!);
      }
    }

    const workers = Array.from(
      { length: Math.min(concurrency, Math.max(uniqueTargets.length, 1)) },
      () => worker()
    );
    await Promise.all(workers);

    return {
      updated,
      failed,
      cancelled: opts.signal.aborted,
    };
  }

  const immersiveDetail =
    mode === "cava" && mobilePanel === "detalle";

  return (
    <main className="grain relative min-h-screen min-h-[100dvh]">
      {showHowTo ? (
        <div
          className="fixed inset-0 z-[80] flex items-end justify-center p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-label={t("cava.howItWorks")}
        >
          <button
            type="button"
            className="absolute inset-0 bg-[rgba(26,23,20,0.45)]"
            aria-label={t("common.close")}
            onClick={() => setShowHowTo(false)}
          />
          <div className="panel-focus relative z-10 max-h-[min(88dvh,720px)] w-full max-w-lg overflow-y-auto p-5 sm:p-6">
            <FirstRunGuide
              variant="howto"
              onScan={() => {
                setShowHowTo(false);
                openEncuentro();
              }}
              onDismiss={() => setShowHowTo(false)}
            />
            <button
              type="button"
              className="mt-4 w-full min-h-[44px] text-sm text-ink-soft underline-offset-2 hover:text-ink hover:underline"
              onClick={() => setShowHowTo(false)}
            >
              {t("guide.closeGuide")}
            </button>
          </div>
        </div>
      ) : null}
      <div
        className={[
          "relative z-10 mx-auto flex w-full max-w-[1400px] flex-col md:px-8 xl:pb-6",
          immersiveDetail
            ? "px-3 pb-[calc(4.75rem+env(safe-area-inset-bottom))] pt-[max(0.5rem,env(safe-area-inset-top))]"
            : "px-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] pt-[max(1.25rem,env(safe-area-inset-top))]",
        ].join(" ")}
      >
        {!isOnline ? (
          <div
            role="status"
            className="mb-4 rounded-[10px] border border-[rgba(110,31,44,0.22)] bg-[rgba(110,31,44,0.06)] px-3 py-2.5 text-sm text-ink"
          >
            {t("cava.offlineBanner")}
          </div>
        ) : syncError ? (
          <div
            role="alert"
            className="mb-4 flex items-start justify-between gap-3 rounded-[10px] border border-[rgba(110,31,44,0.35)] bg-[rgba(110,31,44,0.08)] px-3 py-2.5 text-sm text-ink"
          >
            <p className="min-w-0 flex-1">{formatCloudNotice(syncError, t)}</p>
            <button
              type="button"
              className="shrink-0 text-xs text-ink-soft underline-offset-2 hover:text-ink hover:underline"
              onClick={clearSyncError}
            >
              {t("common.close")}
            </button>
          </div>
        ) : syncOk ? (
          <div
            role="status"
            className="mb-4 flex items-start justify-between gap-3 rounded-[10px] border border-[rgba(62,92,58,0.28)] bg-[rgba(62,92,58,0.08)] px-3 py-2.5 text-sm text-ink"
          >
            <p className="min-w-0 flex-1">{formatCloudNotice(syncOk, t)}</p>
            <button
              type="button"
              className="shrink-0 text-xs text-ink-soft underline-offset-2 hover:text-ink hover:underline"
              onClick={clearSyncOk}
            >
              {t("common.close")}
            </button>
          </div>
        ) : null}
        <header
          className={[
            "shrink-0 flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between",
            immersiveDetail ? "hidden xl:flex" : "flex",
          ].join(" ")}
        >
          <div className="min-w-0">
            <BrandMark size="md" />
            <DisplayNameEditor />
            {/* Desktop only — mobile uses bottom nav Botellas / Escanear / Mapa */}
            <div className="mt-3 hidden xl:inline-flex rounded-[10px] border border-[var(--line)] bg-[rgba(255,252,247,0.55)] p-1">
              <button
                type="button"
                className={[
                  "min-h-[44px] rounded-[8px] px-4 text-base transition",
                  mode === "cava"
                    ? "bg-[rgba(110,31,44,0.12)] font-medium text-ink"
                    : "text-ink-soft",
                ].join(" ")}
                onClick={() => setMode("cava")}
              >
                {t("cava.title")}
              </button>
              <button
                type="button"
                className={[
                  "min-h-[44px] rounded-[8px] px-4 text-base transition",
                  mode === "stats"
                    ? "bg-[rgba(110,31,44,0.12)] font-medium text-ink"
                    : "text-ink-soft",
                ].join(" ")}
                onClick={() => setMode("stats")}
              >
                {t("cava.pulse")}
              </button>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-ink-soft">
            {ready ? (
              <>
                <span>
                  <strong className="text-ink">{stats.bottles}</strong>{" "}
                  {t("common.bottles")}
                </span>
                <span className="hidden sm:inline">
                  Cavatale{" "}
                  <strong className="text-ink">
                    {formatCavataleRating(stats.avgCavatale)}
                  </strong>
                </span>
              </>
            ) : null}
            <div className="flex flex-wrap items-center justify-end gap-x-2 gap-y-2">
              <button
                type="button"
                className={[
                  "btn min-h-[40px] px-3.5 text-sm xl:hidden",
                  mode === "stats" ? "btn-primary" : "btn-ghost",
                ].join(" ")}
                onClick={() => {
                  closeMoreMenu();
                  setMode("stats");
                }}
              >
                {t("cava.pulse")}
              </button>
              <CurrencySwitcher />
              <LanguageSwitcher compact />
              <details ref={moreMenuRef} className="relative">
                <summary className="flex min-h-[40px] cursor-pointer list-none items-center px-1 text-sm underline-offset-2 hover:text-ink hover:underline [&::-webkit-details-marker]:hidden">
                  {t("common.more")}
                </summary>
                <div className="absolute right-0 z-20 mt-1 min-w-[10.5rem] rounded-[10px] border border-[var(--line)] bg-[rgba(255,252,247,0.98)] p-1.5 shadow-sm backdrop-blur-sm">
                  {user ? (
                    <button
                      type="button"
                      className="flex w-full min-h-[48px] items-center rounded-[8px] px-3 text-left text-base text-ink hover:bg-[rgba(110,31,44,0.06)]"
                      onClick={() => {
                        closeMoreMenu();
                        openShareCava();
                      }}
                    >
                      {t("cava.shareCava")}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="flex w-full min-h-[48px] items-center rounded-[8px] px-3 text-left text-base text-ink hover:bg-[rgba(110,31,44,0.06)]"
                    onClick={() => {
                      closeMoreMenu();
                      handleInviteFriend();
                    }}
                  >
                    {t("cava.invite")}
                  </button>
                  <button
                    type="button"
                    className="flex w-full min-h-[48px] items-center rounded-[8px] px-3 text-left text-base text-ink hover:bg-[rgba(110,31,44,0.06)]"
                    onClick={() => {
                      closeMoreMenu();
                      setShowHowTo(true);
                    }}
                  >
                    {t("cava.howItWorks")}
                  </button>
                  <button
                    type="button"
                    className="flex w-full min-h-[48px] items-center rounded-[8px] px-3 text-left text-base text-ink hover:bg-[rgba(110,31,44,0.06)]"
                    onClick={() => {
                      closeMoreMenu();
                      setImportCsvOpen(true);
                    }}
                  >
                    {t("importCsv.title")}
                  </button>
                  <button
                    type="button"
                    className="flex w-full min-h-[48px] items-center rounded-[8px] px-3 text-left text-base text-ink hover:bg-[rgba(110,31,44,0.06)] disabled:opacity-45"
                    disabled={!ready || wines.length === 0}
                    onClick={() => {
                      closeMoreMenu();
                      downloadWinesXlsx(wines, cellars);
                    }}
                  >
                    {t("export.excel")}
                  </button>
                  {user ? (
                    <button
                      type="button"
                      className="flex w-full min-h-[48px] items-center rounded-[8px] px-3 text-left text-base text-ink hover:bg-[rgba(110,31,44,0.06)]"
                      onClick={() => {
                        closeMoreMenu();
                        setWriteOpen(true);
                      }}
                    >
                      {t("cava.writeCavatale")}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="flex w-full min-h-[48px] items-center rounded-[8px] px-3 text-left text-base text-ink hover:bg-[rgba(110,31,44,0.06)]"
                    onClick={() => {
                      closeMoreMenu();
                      void signOut().then(() => {
                        window.location.href = "/";
                      });
                    }}
                  >
                    {t("cava.signOut")}
                  </button>
                  {user ? (
                    <button
                      type="button"
                      className="flex w-full min-h-[48px] items-center rounded-[8px] px-3 text-left text-sm text-ink-soft hover:bg-[rgba(110,31,44,0.06)]"
                      onClick={() => {
                        closeMoreMenu();
                        setDeleteAccountOpen(true);
                      }}
                    >
                      {t("deleteAccount.menu")}
                    </button>
                  ) : null}
                </div>
              </details>
            </div>
          </div>
        </header>

        {!immersiveDetail ? <InstallAppHint /> : null}

        {showShareNudge && !immersiveDetail ? (
          <div className="mt-4 rounded-[12px] border border-[rgba(110,31,44,0.22)] bg-[rgba(110,31,44,0.06)] p-4 text-sm text-ink">
            <p className="font-medium">{t("cava.shareNudgeTitle")}</p>
            <p className="mt-1 text-ink-soft">{t("cava.shareNudgeBody")}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                className="btn btn-primary min-h-[40px] px-3 text-sm"
                onClick={openShareCava}
              >
                {t("cava.shareCava")}
              </button>
              <button
                type="button"
                className="btn btn-ghost min-h-[40px] px-3 text-sm"
                onClick={dismissShareNudge}
              >
                {t("cava.shareNudgeLater")}
              </button>
            </div>
          </div>
        ) : null}

        {!configured ? (
          <div className="mt-4 rounded-[12px] border border-[var(--line)] bg-[rgba(255,252,247,0.7)] p-4 text-sm text-ink">
            <p className="font-medium">{t("cava.missingSupabaseTitle")}</p>
            <p className="mt-1 text-ink-soft">
              {t("cava.missingSupabaseSetupBody")}
            </p>
          </div>
        ) : null}

        {canImportLocal ? (
          <div className="mt-4 rounded-[12px] border border-[rgba(110,31,44,0.25)] bg-[rgba(110,31,44,0.06)] p-4 text-sm text-ink">
            <p className="font-medium">{t("cava.localBottlesTitle")}</p>
            <p className="mt-1 text-ink-soft">{t("cava.localImportBody")}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                className="btn btn-primary min-h-[40px] px-3 text-sm"
                onClick={() => void importLocalCellar()}
              >
                {t("cava.importToAccount")}
              </button>
              <button
                type="button"
                className="btn btn-ghost min-h-[40px] px-3 text-sm"
                onClick={dismissImportOffer}
              >
                {t("cava.shareNudgeLater")}
              </button>
            </div>
          </div>
        ) : null}

        {/* Keep out of document flow — an in-flow "Cargando…" shifts the whole page when ready flips. */}
        {!ready ? (
          <p className="sr-only" aria-live="polite">
            {t("cava.loading")}
          </p>
        ) : null}

        {ready && wines.length === 0 && !tryPendingDismissed && readTryPending() ? (
          <div className="mb-4 rounded-[14px] border border-[rgba(110,31,44,0.2)] bg-[rgba(110,31,44,0.05)] px-4 py-3">
            <p className="text-sm text-ink">
              {t("try.pendingTitle", { name: readTryPending()?.identity.name ?? "" })}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                className="btn btn-primary min-h-[44px] px-4 text-sm"
                onClick={() => {
                  const pending = readTryPending();
                  clearTryPending();
                  setTryPendingDismissed(true);
                  if (!pending) return;
                  openEncuentro({
                    name: pending.identity.name,
                    winery: pending.identity.winery,
                    country: pending.identity.country,
                    region: pending.identity.region,
                    type: pending.identity.type,
                    grape: pending.identity.grape,
                    aging: pending.identity.aging,
                    vintage: pending.identity.vintage,
                    vivino: pending.research.kimiVivino,
                    price: pending.research.kimiPrice,
                    purchasePrice: null,
                    cellarId: null,
                    location: "",
                  });
                }}
              >
                {t("try.pendingAdd")}
              </button>
              <button
                type="button"
                className="btn btn-ghost min-h-[44px] px-4 text-sm"
                onClick={() => {
                  clearTryPending();
                  setTryPendingDismissed(true);
                }}
              >
                {t("try.pendingDismiss")}
              </button>
            </div>
          </div>
        ) : null}

        {ready && wines.length > 0 ? (
          <>
            <CellarQuickActions
              onScan={() => openEncuentro()}
              onPairMeal={() => setFoodPairOpen(true)}
            />
          </>
        ) : null}

        {addedToast ? (
          <p
            className="mt-3 rounded-[10px] border border-[rgba(110,31,44,0.22)] bg-[rgba(110,31,44,0.07)] px-3 py-2 text-sm text-[var(--wine-deep)]"
            role="status"
          >
            {addedToast}
          </p>
        ) : null}

        {locateToast ? (
          <p
            className="mt-3 rounded-[10px] border border-[rgba(110,31,44,0.28)] bg-[rgba(110,31,44,0.1)] px-3 py-2 text-sm font-medium text-[var(--wine-deep)]"
            role="status"
          >
            {locateToast}
          </p>
        ) : null}

        {importPlaceIds.length > 0 ? (
          <div className="mt-3 rounded-[12px] border border-[rgba(110,31,44,0.22)] bg-[rgba(110,31,44,0.06)] p-4 text-sm text-ink">
            <p className="font-medium">
              {t("importCsv.placeNudgeTitle", { count: importPlaceIds.length })}
            </p>
            <p className="mt-1 text-ink-soft">{t("importCsv.placeNudgeBody")}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                className="btn btn-primary min-h-[40px] px-3 text-sm"
                onClick={() => autoPlaceImportedBottles()}
              >
                {t("importCsv.placeBulkCta")}
              </button>
              <button
                type="button"
                className="btn btn-ghost min-h-[40px] border border-[var(--line)] px-3 text-sm"
                onClick={() => openImportPlaceSheet(importPlaceIds)}
              >
                {t("importCsv.placeNudgeCta")}
              </button>
              <button
                type="button"
                className="btn btn-ghost min-h-[40px] px-3 text-sm"
                onClick={() => {
                  importPlaceContinueRef.current = false;
                  setImportPlaceIds([]);
                }}
              >
                {t("importCsv.placeNudgeLater")}
              </button>
            </div>
          </div>
        ) : null}

        {mode === "stats" ? (
          <div className="mt-6 space-y-5">
            <StatsDashboard
              wines={wines}
              cellars={cellars}
              history={history}
              onSelectWine={(w) => selectWine(w, true, "lista")}
              onSetVintage={(w, vintage) => {
                updateWine(w.id, { ...wineToDraft(w), vintage });
              }}
              onRefreshPrices={refreshCellarPrices}
              onRefreshMarket={refreshCellarMarket}
            />
          </div>
        ) : !ready ? (
          <div className="mt-6 space-y-4" aria-busy="true" aria-live="polite">
            <p className="flex items-center gap-2 text-sm text-ink-soft">
              <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-[var(--wine-soft)]" />
              {t("cava.loading")}
            </p>
            <div className="h-10 animate-pulse rounded-[10px] bg-[rgba(110,31,44,0.06)]" />
            <div className="grid gap-4 xl:grid-cols-[1.1fr_0.9fr]">
              <div className="h-[280px] animate-pulse rounded-[14px] bg-[rgba(110,31,44,0.05)]" />
              <div className="h-[280px] animate-pulse rounded-[14px] bg-[rgba(110,31,44,0.05)]" />
            </div>
          </div>
        ) : wines.length === 0 ? (
          <div className="space-y-6">
            <FirstRunGuide
              onScan={() => openEncuentro()}
              onManual={() => openAdd("", { step: "form" })}
              onImport={() => setImportCsvOpen(true)}
            />

            <div className="space-y-4">
              <CellarUnitsBar
                cellars={cellars}
                wines={wines}
                activeId={activeCellar?.id ?? null}
                onSelect={setActiveCellarId}
                onAdd={addCellarUnit}
                onUpdate={updateCellarUnit}
                onDelete={deleteCellarUnit}
              />
              <section className="panel-focus p-3 sm:p-5">
                <div className="mb-3 flex items-baseline justify-between gap-3 sm:mb-4">
                  <h2 className="display text-xl text-ink sm:text-2xl">
                    {activeCellar ? activeCellar.name : t("cava.cellarMap")}
                  </h2>
                  <p className="micro-label text-ink-soft">
                    {t("cava.tapToAdd")}
                  </p>
                </div>
                {activeCellar ? (
                  <CellarMap
                    wines={wines}
                    cols={activeCellar.cols}
                    rows={activeCellar.rows}
                    cellarId={activeCellar.id}
                    title={activeCellar.name}
                    highlightedIds={new Set()}
                    selectedId={null}
                    onSelect={() => {}}
                    onEmptySlot={(slot) => openAdd(slot, { step: "pick" })}
                  />
                ) : (
                  <p className="text-sm text-ink-soft">
                    {t("cava.createUnitHint")}
                  </p>
                )}
              </section>
            </div>
          </div>
        ) : (
          <>
        {showStoryNext &&
          !(mode === "cava" && mobilePanel === "detalle") ? (
          <div className="shrink-0">
            <FirstRunGuide
              variant="story-next"
              onScan={() => openEncuentro()}
              onTellStory={() => {
                if (selected) {
                  selectWine(
                    selected,
                    true,
                    mobilePanel === "mapa" ? "mapa" : "lista"
                  );
                }
              }}
              onDismiss={dismissStoryHint}
            />
          </div>
        ) : null}
        <div
          className={[
            "mt-5 shrink-0 space-y-4 sm:mt-6",
            mobilePanel === "detalle" ? "hidden xl:block" : "",
          ].join(" ")}
        >
          <CellarUnitsBar
            cellars={cellars}
            wines={wines}
            activeId={activeCellar?.id ?? null}
            onSelect={setActiveCellarId}
            onAdd={addCellarUnit}
            onUpdate={updateCellarUnit}
            onDelete={deleteCellarUnit}
          />
          {movingWineId ? (
            <div className="rounded-[10px] border border-[rgba(110,31,44,0.35)] bg-[rgba(250,249,245,0.96)] px-3 py-2.5">
              <p className="text-sm font-medium text-ink">
                {t("cava.moving")} ·{" "}
                {wines.find((w) => w.id === movingWineId)?.name ??
                  t("common.bottle")}
              </p>
              <p className="text-xs text-ink-soft">{t("cava.movingHint")}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  className="btn btn-primary min-h-[36px] px-3 text-xs disabled:opacity-50"
                  disabled={!firstEmptyInActive}
                  onClick={() => {
                    if (firstEmptyInActive) {
                      handlePlaceMovingWine(firstEmptyInActive);
                    }
                  }}
                >
                  {firstEmptyInActive
                    ? t("cava.occupySlot")
                    : t("cava.noEmptySlots")}
                </button>
                <button
                  type="button"
                  className="text-xs font-medium text-[var(--wine)] underline-offset-2 hover:underline"
                  onClick={() => setMovingWineId(null)}
                >
                  {t("common.cancel")}
                </button>
              </div>
            </div>
          ) : null}
          <FiltersBar
            filters={filters}
            onChange={setFilters}
            total={visible.length}
            wines={wines}
          />
        </div>

        <div className="flex flex-col">
        <ResizableDesktopPanels
          map={
            <section className="panel-focus p-5">
              <div className="mb-4 flex items-baseline justify-between gap-3">
                <h2 className="display text-2xl text-ink">
                  {activeCellar ? activeCellar.name : t("cava.cellarMap")}
                </h2>
                <p className="text-xs uppercase tracking-[0.16em] text-ink-soft">
                  {t("cava.freeSlots", { count: stats.emptySlots })}
                </p>
              </div>
              {activeCellar ? (
                <CellarMap
                  wines={wines}
                  cols={activeCellar.cols}
                  rows={activeCellar.rows}
                  cellarId={activeCellar.id}
                  title={activeCellar.name}
                  highlightedIds={highlightedIds}
                  selectedId={selected?.id ?? null}
                  focusWineId={mapFocusWineId}
                  focusToken={locateToken}
                  movingWineId={movingWineId}
                  onSelect={(w) => selectWine(w)}
                  onEmptySlot={(slot) => openAdd(slot, { step: "pick" })}
                  onMoveWine={handleMoveWine}
                  onPickForMove={(w) => {
                    setMovingWineId(w.id);
                    setSelectedId(w.id);
                    setMobilePanel("mapa");
                  }}
                  onCancelMove={() => setMovingWineId(null)}
                  onPlaceAt={handlePlaceMovingWine}
                />
              ) : (
                <p className="text-sm text-ink-soft">
                  {t("cava.createUnitHint")}
                </p>
              )}
            </section>
          }
          inventory={
            <section className="panel-quiet flex h-full min-h-0 flex-col overflow-hidden p-5">
              <div className="mb-4 flex shrink-0 items-baseline justify-between gap-3">
                <h2 className="display text-2xl text-ink">{t("cava.inventory")}</h2>
                <p className="text-sm text-ink-soft">{visible.length}</p>
              </div>
              <WineList
                wines={visible}
                cellars={cellars}
                selectedId={selected?.id ?? null}
                onSelect={(w) => selectWine(w)}
                inventoryCount={wines.length}
                onClearFilters={() => setFilters(initialFilters)}
              />
            </section>
          }
          detail={
            <section className="panel-focus min-w-0 p-5">
              <WineDetail {...detailProps} />
            </section>
          }
        />

        <div className="mobile-only mt-5 shrink-0">
          {mobilePanel === "mapa" && (
            <section
              className={[
                "panel-focus p-3 sm:p-4",
                mapPick && !movingWineId ? "pb-36" : "",
              ].join(" ")}
            >
              <div className="mb-3 flex items-baseline justify-between gap-3">
                <h2 className="display text-xl text-ink sm:text-2xl">
                  {activeCellar ? activeCellar.name : t("cava.map")}
                </h2>
                <p className="micro-label text-ink-soft">
                  {t("cava.tapSlotsHint")}
                </p>
              </div>
              {activeCellar ? (
                <CellarMap
                  wines={wines}
                  cols={activeCellar.cols}
                  rows={activeCellar.rows}
                  cellarId={activeCellar.id}
                  title={activeCellar.name}
                  highlightedIds={highlightedIds}
                  selectedId={selected?.id ?? null}
                  focusWineId={mapFocusWineId}
                  focusToken={locateToken}
                  movingWineId={movingWineId}
                  onSelect={(w) => {
                    selectWine(w, false, "mapa");
                    setMapPickId(w.id);
                  }}
                  hideInlineMove
                  onEmptySlot={(slot) => openAdd(slot, { step: "pick" })}
                  onMoveWine={handleMoveWine}
                  onPickForMove={(w) => {
                    setMovingWineId(w.id);
                    setSelectedId(w.id);
                  }}
                  onCancelMove={() => setMovingWineId(null)}
                  onPlaceAt={handlePlaceMovingWine}
                />
              ) : (
                <p className="text-sm text-ink-soft">
                  {t("cava.createUnitGridHint")}
                </p>
              )}
            </section>
          )}

          {mobilePanel === "lista" && (
            <section className="panel-quiet flex flex-col p-3 sm:p-4">
              <OpenTonightStrip
                wines={wines}
                onSelectWine={(w) => selectWine(w, true, "lista")}
                onLocateWine={(w) => locateWineOnMap(w)}
                onOpenedWine={(w) => openDepart(w, "opened")}
              />
              <div className="mb-3 flex items-baseline justify-between gap-3">
                <h2 className="display text-xl text-ink sm:text-2xl">
                  {t("cava.inventory")}
                </h2>
                <p className="text-sm text-ink-soft">{visible.length}</p>
              </div>
              <WineList
                wines={visible}
                cellars={cellars}
                selectedId={selected?.id ?? null}
                onSelect={(w) => selectWine(w, true, "lista")}
                compact
                inventoryCount={wines.length}
                onClearFilters={() => setFilters(initialFilters)}
              />
            </section>
          )}

          {mobilePanel === "detalle" && (
            <section
              className="panel-focus mobile-detail-sheet mobile-detail-sheet--immersive p-0"
              aria-label={t("cava.bottleDetail")}
            >
              <div className="mobile-detail-sheet__bar">
                <button
                  type="button"
                  className="inline-flex min-h-[44px] min-w-[44px] items-center gap-1 rounded-[10px] px-2 text-sm font-medium text-ink"
                  onClick={leaveDetail}
                >
                  <span aria-hidden className="text-base leading-none">
                    ←
                  </span>
                  <span>
                    {detailReturn === "mapa"
                      ? t("cava.backToMap")
                      : t("cava.backToList")}
                  </span>
                </button>
              </div>
              <div className="mobile-detail-sheet__body">
                <WineDetail {...detailProps} embeddedInSheet />
              </div>
            </section>
          )}
        </div>
        </div>

        <div
          className={[
            "mt-4 flex shrink-0 flex-wrap items-center gap-3 text-xs text-ink-soft xl:mt-3",
            immersiveDetail ? "hidden xl:flex" : "",
          ].join(" ")}
        >
          {wines.length > 0 ? (
            <button
              type="button"
              className="underline-offset-2 hover:text-ink hover:underline disabled:opacity-50"
              disabled={clearing}
              onClick={() => void handleVaciarCava()}
            >
              {clearing ? t("cava.clearing") : t("cava.clearCellar")}
            </button>
          ) : null}
          <span className="text-sm text-ink-soft">
            {user?.email
              ? t("cava.savedCloudEmail", { email: user.email })
              : t("cava.savedCloud")}
          </span>
        </div>
          </>
        )}

        {mode === "cava" &&
        mobilePanel === "mapa" &&
        mapPick &&
        !movingWineId ? (
          <SelectedBottleBar
            wine={mapPick}
            cellars={cellars}
            onOpened={() => openDepart(mapPick, "opened")}
            onRemove={() => openDepart(mapPick, "removed")}
            onView={() => selectWine(mapPick, true, "mapa")}
            onMove={() => {
              setMovingWineId(mapPick.id);
              setSelectedId(mapPick.id);
            }}
          />
        ) : null}

        <nav className="mobile-nav" aria-label={t("cava.navLabel")}>
          <div className="mx-auto grid max-w-lg grid-cols-3 gap-1">
            <button
              type="button"
              className="mobile-nav-btn"
              aria-current={
                mode === "cava" && mobilePanel === "lista" ? "page" : undefined
              }
              onClick={() => {
                setMode("cava");
                setMobilePanel("lista");
              }}
            >
              <span>{t("cava.list")}</span>
            </button>
            <button
              type="button"
              className="mobile-nav-btn mobile-nav-btn--primary"
              onClick={() => openEncuentro()}
            >
              <span>{t("cava.navScan")}</span>
            </button>
            <button
              type="button"
              className="mobile-nav-btn"
              aria-current={
                mode === "cava" && mobilePanel === "mapa" ? "page" : undefined
              }
              onClick={() => {
                setMode("cava");
                setMobilePanel("mapa");
                setMapPickId((prev) => prev ?? selectedId);
              }}
            >
              <span>{t("cava.map")}</span>
            </button>
          </div>
        </nav>
      </div>

      <WineFormModal
        open={formOpen}
        wines={wines}
        cellars={cellars}
        activeCellarId={activeCellar?.id ?? null}
        initialSlot={formSlot}
        initialStep={formInitialStep}
        prefillDraft={formPrefill}
        prefillLabelImage={formLabelImage}
        prefillRating={formStoryPreview?.cavataleRating ?? null}
        prefillParts={formStoryPreview?.cavataleParts ?? null}
        editing={editing}
        onClose={() => {
          pendingStoryRef.current = null;
          setFormStoryPreview(null);
          setFormOpen(false);
          setEditing(null);
          setFormSlot("");
          setFormInitialStep("pick");
          setFormPrefill(null);
          setFormLabelImage(null);
        }}
        onRequestStory={(draft) => {
          setFormOpen(false);
          setEditing(null);
          setFormSlot("");
          setFormInitialStep("pick");
          setFormPrefill(null);
          openEncuentro(draft);
        }}
        onSubmit={async (draft, extras) => {
          const story = pendingStoryRef.current;
          let wineId: string;
          if (editing) {
            updateWine(editing.id, draft);
            if (story) saveKimiResearch(editing.id, story);
            pendingStoryRef.current = null;
            wineId = editing.id;
            setSelectedId(editing.id);
          } else {
            const created = await addWineConfirmed(draft, story);
            if (!created) return false;
            track("wine_added", {
              source: story || extras?.labelImageDataUrl ? "scan" : "manual",
              count: 1,
            });
            pendingStoryRef.current = null;
            wineId = created.id;
            setSelectedId(created.id);
            if (created.cellarId) setActiveCellarId(created.cellarId);
            setLocateTargetId(created.id);
            setLocateToken((n) => n + 1);
            if (created.slot && created.slot !== "abajo") {
              setMobilePanel("mapa");
            } else if (!formSlot) {
              setMobilePanel("detalle");
            }
            const slotLabel =
              draft.location && draft.location !== "abajo"
                ? t("cava.addedToastSlot", { slot: draft.location })
                : "";
            if (addedToastTimerRef.current) {
              window.clearTimeout(addedToastTimerRef.current);
            }
            setAddedToast(t("cava.addedToast", { slot: slotLabel }));
            addedToastTimerRef.current = window.setTimeout(() => {
              setAddedToast(null);
              addedToastTimerRef.current = null;
            }, 4500);
            if (wineNeedsMapSlot(created)) {
              importPlaceContinueRef.current = false;
              setImportPlaceIds((prev) =>
                prev.includes(created.id) ? prev : [...prev, created.id]
              );
            }
          }

          const dataUrl = extras?.labelImageDataUrl;
          if (dataUrl && user?.id) {
            try {
              const path = await uploadLabelImage(user.id, wineId, dataUrl);
              setLabelImageUrl(wineId, path);
            } catch {
              // Wine is saved; label upload can fail if storage isn't migrated yet.
            }
          }
          return true;
        }}
      />

      <EncuentroModal
        open={encuentroOpen}
        prefill={encuentroPrefill}
        onClose={() => {
          setEncuentroOpen(false);
          setEncuentroPrefill(null);
        }}
        onSave={(entry) => {
          saveEncounter(entry);
        }}
        onAlsoAddToCava={(draft, extras) => {
          setEncuentroOpen(false);
          setEncuentroPrefill(null);
          openAdd("", {
            step: "form",
            prefill: draft,
            labelImageDataUrl: extras?.labelImageDataUrl ?? null,
          });
          pendingStoryRef.current = extras?.research ?? null;
          setFormStoryPreview(extras?.research ?? null);
        }}
      />

      <FoodPairModal
        open={foodPairOpen}
        wines={wines}
        onClose={() => setFoodPairOpen(false)}
        onOpenWine={(wineId) => {
          setSelectedId(wineId);
          setMobilePanel("detalle");
        }}
      />

      <ShareCavaModal
        open={shareCavaOpen}
        onClose={() => setShareCavaOpen(false)}
      />

      <ImportCsvModal
        open={importCsvOpen}
        cellars={cellars}
        activeCellarId={activeCellarId}
        onClose={() => setImportCsvOpen(false)}
        onImport={(drafts) => {
          const created = addWines(drafts);
          if (created.length) {
            track("wine_added", { source: "import", count: created.length });
          }
          const unplaced = created.filter((w) => wineNeedsMapSlot(w));
          if (addedToastTimerRef.current) {
            window.clearTimeout(addedToastTimerRef.current);
          }
          setAddedToast(
            unplaced.length > 0 && unplaced.length === created.length
              ? t("importCsv.toastUnplaced", { count: created.length })
              : unplaced.length > 0
                ? t("importCsv.toastPartialPlace", {
                    count: created.length,
                    unplaced: unplaced.length,
                  })
                : t("importCsv.toast", { count: created.length })
          );
          addedToastTimerRef.current = window.setTimeout(() => {
            setAddedToast(null);
            addedToastTimerRef.current = null;
          }, 4500);
          setImportPlaceIds(unplaced.map((w) => w.id));
          importPlaceContinueRef.current = false;
          if (created[0]) {
            setSelectedId(created[0].id);
            setMode("cava");
            setMobilePanel(unplaced.length > 0 ? "mapa" : "lista");
          }
        }}
      />

      <DepartTasteModal
        open={Boolean(departWineTarget)}
        wine={departWineTarget}
        action={departAction}
        onClose={() => setDepartWineTarget(null)}
        onSaveDiscovery={(w, research) => saveKimiResearch(w.id, research)}
        onConfirm={(extras) => {
          if (!departWineTarget) return;
          const wine = departWineTarget;
          void (async () => {
            let photoUrl = wine.labelImageUrl ?? null;
            if (extras.photoDataUrl && user?.id) {
              try {
                photoUrl = await uploadLabelImage(
                  user.id,
                  `taste-${wine.id}`,
                  extras.photoDataUrl
                );
              } catch {
                // Keep existing label path if upload fails.
              }
            }
            handleDepart(wine, departAction, {
              ...extras,
              photoUrl,
              photoDataUrl: null,
            });
          })();
        }}
      />

      {moveSheetWine ? (
        <MoveWineSheet
          wine={moveSheetWine}
          cellars={cellars}
          wines={wines}
          onClose={() => {
            importPlaceContinueRef.current = false;
            setMoveSheetWine(null);
          }}
          onConfirm={handleMoveSheetConfirm}
        />
      ) : null}

      <InviteClubCard
        open={inviteClubOpen}
        onClose={() => setInviteClubOpen(false)}
      />
      <WriteCavataleModal
        open={writeOpen}
        onClose={() => setWriteOpen(false)}
      />
      <DeleteAccountModal
        open={deleteAccountOpen}
        onClose={() => setDeleteAccountOpen(false)}
        onDeleted={() => {
          void signOut().finally(() => {
            window.location.href = "/";
          });
        }}
      />
    </main>
  );
}
