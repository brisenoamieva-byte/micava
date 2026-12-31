"use client";

import { useEffect, type ReactNode } from "react";
import Link from "next/link";
import { BrandMark } from "@/components/BrandMark";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { useLocale } from "@/lib/i18n";

function Mail() {
  return (
    <a
      href="mailto:brisenoamieva@gmail.com"
      className="text-ink underline-offset-2 hover:underline"
    >
      brisenoamieva@gmail.com
    </a>
  );
}

function Shell({
  title,
  updated,
  children,
  footer,
}: {
  title: string;
  updated: string;
  children: ReactNode;
  footer: ReactNode;
}) {
  return (
    <main className="grain relative min-h-screen min-h-[100dvh]">
      <div className="relative z-10 mx-auto max-w-2xl px-5 pb-16 pt-[max(2rem,env(safe-area-inset-top))] sm:px-6">
        <div className="flex items-center justify-between gap-3">
          <BrandMark size="sm" />
          <LanguageSwitcher compact />
        </div>
        <article className="mt-10 space-y-8 text-sm leading-relaxed text-ink">
          <header>
            <h1 className="display text-4xl text-ink sm:text-5xl">{title}</h1>
            <p className="mt-2 text-ink-soft">{updated}</p>
          </header>
          {children}
        </article>
        <div className="mt-12 flex flex-wrap gap-4 text-sm text-ink-soft">
          {footer}
        </div>
      </div>
    </main>
  );
}

function Section({
  heading,
  children,
}: {
  heading: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-2">
      <h2 className="text-lg font-medium text-ink">{heading}</h2>
      {children}
    </section>
  );
}

export function TermsArticle() {
  const { locale } = useLocale();
  const en = locale === "en";

  useEffect(() => {
    document.title = en
      ? "Terms of service — Cavatale"
      : "Condiciones del servicio — Cavatale";
  }, [en]);

  if (!en) {
    return (
      <Shell
        title="Condiciones del servicio"
        updated="Última actualización: 25 de julio de 2026"
        footer={
          <>
            <Link href="/" className="underline-offset-2 hover:underline">
              ← Volver al inicio
            </Link>
            <Link href="/privacidad" className="underline-offset-2 hover:underline">
              Política de privacidad
            </Link>
          </>
        }
      >
        <p className="text-ink-soft">
          Estas condiciones regulan el uso de{" "}
          <strong className="text-ink">Cavatale</strong> (cavatale.com) y sus
          funciones relacionadas. Al crear una cuenta o usar la aplicación,
          aceptas estas condiciones y nuestra{" "}
          <Link href="/privacidad" className="text-ink underline-offset-2 hover:underline">
            Política de privacidad
          </Link>
          .
        </p>
        <Section heading="1. El servicio">
          <p className="text-ink-soft">
            Cavatale es una aplicación para gestionar una cava personal de
            vinos: inventario, mapa de muebles, historias y valoraciones
            asistidas por IA, y —si lo activas— una cava pública. El producto
            puede estar en beta y cambiar con el tiempo.
          </p>
        </Section>
        <Section heading="2. Elegibilidad">
          <p className="text-ink-soft">
            Debes tener la edad legal para consumir alcohol en tu jurisdicción
            y capacidad para aceptar estos términos. No uses Cavatale si las
            leyes locales te lo prohíben.
          </p>
        </Section>
        <Section heading="3. Tu cuenta">
          <ul className="list-disc space-y-1.5 pl-5 text-ink-soft">
            <li>
              Eres responsable de la confidencialidad de tu acceso y de la
              actividad en tu cuenta.
            </li>
            <li>
              Debes proporcionar información veraz en lo esencial y mantenerla
              actualizada.
            </li>
            <li>
              Podemos suspender o cerrar cuentas que abusen del servicio,
              vulneren estas condiciones o pongan en riesgo a otros usuarios.
            </li>
          </ul>
        </Section>
        <Section heading="4. Contenido que publicas">
          <p className="text-ink-soft">
            Conservas los derechos sobre el contenido que subes. Nos concedes
            una licencia limitada para alojarlo, mostrártelo y operar el
            servicio, incluida la generación de historias y calificaciones con
            IA a partir de los datos de botella que indiques.
          </p>
          <p className="text-ink-soft">
            No subas contenido ilegal, ofensivo, que infrinja derechos de
            terceros, ni uses el servicio para acoso, spam o fraude.
          </p>
        </Section>
        <Section heading="5. Cava pública">
          <p className="text-ink-soft">
            Hacer pública tu cava es voluntario. Quien tenga el link puede ver
            tus vinos y calificaciones, nunca precios ni el mapa. El correo no
            se publica. Reporta abusos a <Mail />.
          </p>
        </Section>
        <Section heading="6. Contenido generado por IA">
          <p className="text-ink-soft">
            Las historias, maridajes, precios estimados y la calificación
            Cavatale pueden generarse con inteligencia artificial. Son
            orientativos y pueden contener errores. No sustituyen la ficha de
            la bodega ni un consejo profesional.
          </p>
        </Section>
        <Section heading="7. Propiedad de Cavatale">
          <p className="text-ink-soft">
            La marca, el diseño, el software y los materiales propios son de
            sus titulares. No puedes copiar, revender ni explotar el servicio
            sin autorización, salvo el uso personal permitido aquí.
          </p>
        </Section>
        <Section heading="8. Disponibilidad y cambios">
          <p className="text-ink-soft">
            Procuramos que Cavatale esté disponible, pero no garantizamos un
            servicio ininterrumpido ni libre de errores. Podemos modificar o
            retirar funciones, incluida la beta.
          </p>
        </Section>
        <Section heading="9. Gratuitad">
          <p className="text-ink-soft">
            Hoy el servicio es gratuito. Si en el futuro hubiera planes de pago
            o límites, se dirá con claridad antes de cobrar.
          </p>
        </Section>
        <Section heading="10. Exención de responsabilidad">
          <p className="text-ink-soft">
            En la medida permitida por la ley, Cavatale se ofrece “tal cual”.
            No respondemos por daños indirectos ni por decisiones de compra o
            consumo tomadas a partir de estimaciones o textos de la app. Nada
            aquí limita derechos del consumidor que no puedan renunciarse.
          </p>
        </Section>
        <Section heading="11. Terminación">
          <p className="text-ink-soft">
            Puedes dejar de usar Cavatale cuando quieras y pedir que eliminemos
            tu cuenta escribiendo a <Mail />. Podemos restringir el acceso si
            incumples estas condiciones.
          </p>
        </Section>
        <Section heading="12. Ley aplicable">
          <p className="text-ink-soft">
            Salvo norma imperativa en contrario, estas condiciones se
            interpretan conforme a las leyes de los Estados Unidos Mexicanos,
            sin perjuicio de los derechos irrenunciables de tu lugar de
            residencia.
          </p>
        </Section>
        <Section heading="13. Contacto">
          <p className="text-ink-soft">
            Dudas sobre el servicio o estas condiciones: <Mail />
          </p>
        </Section>
      </Shell>
    );
  }

  return (
    <Shell
      title="Terms of service"
      updated="Last updated: July 25, 2026"
      footer={
        <>
          <Link href="/" className="underline-offset-2 hover:underline">
            ← Back home
          </Link>
          <Link href="/privacidad" className="underline-offset-2 hover:underline">
            Privacy policy
          </Link>
        </>
      }
    >
      <p className="text-ink-soft">
        These terms cover your use of <strong className="text-ink">Cavatale</strong>{" "}
        (cavatale.com). By creating an account or using the app, you accept
        these terms and our{" "}
        <Link href="/privacidad" className="text-ink underline-offset-2 hover:underline">
          Privacy policy
        </Link>
        .
      </p>
      <Section heading="1. The service">
        <p className="text-ink-soft">
          Cavatale is an app for a personal wine cellar: inventory, a map of
          the cabinet, AI-assisted stories and ratings, and — if you turn it
          on — a public cellar. The product may be in beta and can change.
        </p>
      </Section>
      <Section heading="2. Who can use it">
        <p className="text-ink-soft">
          You must be of legal drinking age where you live, and able to accept
          these terms. Don’t use Cavatale if local law forbids it.
        </p>
      </Section>
      <Section heading="3. Your account">
        <ul className="list-disc space-y-1.5 pl-5 text-ink-soft">
          <li>You are responsible for keeping your sign-in private and for what happens in your account.</li>
          <li>Give accurate essentials, such as a real email, and keep them up to date.</li>
          <li>We may suspend or close accounts that abuse the service, break these terms, or put other people at risk.</li>
        </ul>
      </Section>
      <Section heading="4. What you upload">
        <p className="text-ink-soft">
          You keep the rights to what you upload. You give us a limited license
          to host it, show it to you, and run the service, including AI stories
          and ratings from the bottle details you provide.
        </p>
        <p className="text-ink-soft">
          Don’t upload anything illegal, abusive, or that infringes someone
          else’s rights, and don’t use the service to harass, spam, or defraud.
        </p>
      </Section>
      <Section heading="5. Public cellar">
        <p className="text-ink-soft">
          Making your cellar public is optional. Anyone with the link can see
          your wines and ratings, never prices or the map. Your email is not
          published. Report abuse to <Mail />.
        </p>
      </Section>
      <Section heading="6. AI-generated content">
        <p className="text-ink-soft">
          Stories, pairings, estimated prices, and the Cavatale rating may be
          generated with AI. They are a guide and can be wrong. They are not a
          winery’s official sheet and not professional advice.
        </p>
      </Section>
      <Section heading="7. Cavatale’s property">
        <p className="text-ink-soft">
          The Cavatale name, the app design, the software, and our own
          materials belong to their owners. Don’t copy, resell, or exploit the
          service without permission, beyond the personal use these terms allow.
        </p>
      </Section>
      <Section heading="8. Availability and changes">
        <p className="text-ink-soft">
          We try to keep Cavatale available. We don’t promise uninterrupted or
          error-free service. We may change or remove features, including during
          beta.
        </p>
      </Section>
      <Section heading="9. It’s free">
        <p className="text-ink-soft">
          The service is free today. If paid plans or limits appear later, we
          will say so clearly before anyone is charged.
        </p>
      </Section>
      <Section heading="10. Disclaimer">
        <p className="text-ink-soft">
          As far as the law allows, Cavatale is provided “as is.” We are not
          liable for indirect damages or for buying or drinking decisions made
          from estimates or text in the app. Nothing here limits consumer
          rights that cannot be waived.
        </p>
      </Section>
      <Section heading="11. Ending use">
        <p className="text-ink-soft">
          You can stop using Cavatale at any time and ask us to delete your
          account by writing to <Mail />. We may limit access if you break
          these terms.
        </p>
      </Section>
      <Section heading="12. Governing law">
        <p className="text-ink-soft">
          Unless a mandatory rule says otherwise, these terms are read under
          the laws of the United Mexican States, without taking away
          non-waivable rights where you live.
        </p>
      </Section>
      <Section heading="13. Contact">
        <p className="text-ink-soft">
          Questions about the service or these terms: <Mail />
        </p>
      </Section>
    </Shell>
  );
}

export function PrivacyArticle() {
  const { locale } = useLocale();
  const en = locale === "en";

  useEffect(() => {
    document.title = en
      ? "Privacy policy — Cavatale"
      : "Política de privacidad — Cavatale";
  }, [en]);

  if (!en) {
    return (
      <Shell
        title="Política de privacidad"
        updated="Última actualización: 30 de diciembre de 2026"
        footer={
          <Link href="/" className="underline-offset-2 hover:underline">
            ← Volver al inicio
          </Link>
        }
      >
        <p className="text-ink-soft">
          Esta política describe cómo <strong className="text-ink">Cavatale</strong>{" "}
          (cavatale.com) trata la información de quienes usan la aplicación. Al
          crear una cuenta o usar el servicio, aceptas estas prácticas.
        </p>
        <Section heading="1. Responsable">
          <p className="text-ink-soft">
            El responsable del tratamiento es el operador de Cavatale. Para
            ejercer derechos o hacer consultas de privacidad: <Mail />.
          </p>
        </Section>
        <Section heading="2. Datos que recopilamos">
          <ul className="list-disc space-y-1.5 pl-5 text-ink-soft">
            <li>
              <strong className="text-ink">Cuenta:</strong> correo, nombre para
              mostrar y, si entras con Google, los datos básicos que Google
              comparte según los permisos que autorices.
            </li>
            <li>
              <strong className="text-ink">Cava:</strong> botellas, ubicación,
              valoraciones, notas, fotos de etiquetas y el historial que
              registres.
            </li>
            <li>
              <strong className="text-ink">Cava pública:</strong> si la activas,
              el nombre, handle, país, ciudad, bio y tus vinos (sin precios ni
              mapa) pueden verlos quienes tengan tu link.
            </li>
            <li>
              <strong className="text-ink">Uso de la app:</strong> qué
              pantallas y funciones se usan (por ejemplo, abrir la prueba o
              contar una historia), el idioma, de qué sitio llegaste y un
              número al azar guardado en tu navegador. Si tienes sesión, se
              asocia a tu cuenta. No guardamos ahí el nombre de tus vinos, y tu
              dirección IP solo queda como un código. Si tu navegador pide no
              ser rastreado (Do Not Track), no registramos nada de esto.
            </li>
            <li>
              <strong className="text-ink">Límites diarios:</strong> contamos
              las consultas de IA por día, por cuenta o por conexión, para
              evitar abusos.
            </li>
          </ul>
        </Section>
        <Section heading="3. Para qué los usamos">
          <ul className="list-disc space-y-1.5 pl-5 text-ink-soft">
            <li>Crear y mantener tu cuenta y tu cava.</li>
            <li>Generar historias y valoraciones con IA a partir de los datos que indiques.</li>
            <li>Si activaste la cava pública, mostrar tu perfil y tus vinos a quien tenga el link. El correo no se muestra.</li>
            <li>Entender qué funciones sirven, y mejorar la seguridad y el funcionamiento del producto.</li>
            <li>Escribirte sobre el servicio cuando haga falta, por ejemplo para recuperar la contraseña.</li>
          </ul>
        </Section>
        <Section heading="4. Inicio de sesión con Google">
          <p className="text-ink-soft">
            Si eliges continuar con Google, Google confirma tu identidad y nos
            entrega lo mínimo para abrir tu sesión. Ese uso también sigue la{" "}
            <a
              href="https://policies.google.com/privacy"
              target="_blank"
              rel="noopener noreferrer"
              className="text-ink underline-offset-2 hover:underline"
            >
              política de privacidad de Google
            </a>
            . Puedes revocar el acceso desde tu cuenta de Google.
          </p>
        </Section>
        <Section heading="5. Encargados y almacenamiento">
          <p className="text-ink-soft">
            Usamos proveedores para alojar la app y la base de datos. Tus datos
            quedan asociados a tu cuenta, con controles de acceso. Las fotos de
            etiquetas se guardan en el almacenamiento de tu cuenta.
          </p>
          <ul className="list-disc space-y-1.5 pl-5 text-ink-soft">
            <li><strong className="text-ink">Vercel</strong> aloja la app y <strong className="text-ink">Supabase</strong> la base de datos, las cuentas y las fotos.</li>
            <li>
              <strong className="text-ink">Google (Gemini) y Moonshot AI (Kimi)</strong>{" "}
              leen las fotos de etiquetas que escaneas y escriben las historias,
              precios, calificaciones y maridajes. Reciben la foto o los datos
              del vino, el país para el precio y lo que escribas al corregir una
              historia o pedir un maridaje. No les enviamos tu nombre ni tu
              correo, así que no los escribas ahí. Estos proveedores pueden
              procesar los datos fuera de tu país.
            </li>
            <li><strong className="text-ink">FormSubmit</strong> nos entrega por correo los avisos de cuentas nuevas y los mensajes que nos escribes. Recibe tu nombre, tu correo y el mensaje.</li>
          </ul>
          <p className="text-ink-soft">
            La ficha de un vino (historia, fuentes, calificación y precio de
            mercado) puede reutilizarse cuando otra persona consulta el mismo
            vino. No incluye tu nombre, tus notas ni lo que pagaste.
          </p>
        </Section>
        <Section heading="6. Compartición">
          <p className="text-ink-soft">
            No vendemos datos personales. Compartimos información solo contigo,
            con quien tenga tu link si hiciste pública la cava, con proveedores
            que operan el servicio, y cuando la ley lo exija. El mapa, los
            precios y los datos de compra no se publican.
          </p>
        </Section>
        <Section heading="7. Conservación">
          <p className="text-ink-soft">
            Conservamos la información mientras la cuenta esté activa o haga
            falta para el servicio y la ley. Puedes eliminar tu cuenta en la
            app (Más, Eliminar mi cuenta) o pedirlo a <Mail />. Se borran tu
            cava, tus notas, tus fotos, tu historial y tu perfil. Los datos de
            uso quedan sin relación con tu cuenta, y la ficha compartida de
            los vinos se conserva.
          </p>
        </Section>
        <Section heading="8. Tus derechos">
          <p className="text-ink-soft">
            Según la ley que te aplique, puedes pedir acceso, rectificación,
            cancelación u oposición, y la eliminación de la cuenta. Escríbenos
            al correo de arriba.
          </p>
        </Section>
        <Section heading="9. Menores de edad">
          <p className="text-ink-soft">
            Cavatale es para adultos. No está dirigida a menores de la edad
            legal para consumir alcohol. Si crees que un menor nos dio datos,
            escríbenos para eliminarlos.
          </p>
        </Section>
        <Section heading="10. Cambios">
          <p className="text-ink-soft">
            Podemos actualizar esta política. La fecha de última actualización
            reflejará el cambio. Seguir usando el servicio después de publicarla
            implica conocer la versión vigente.
          </p>
        </Section>
        <Section heading="11. Contacto">
          <p className="text-ink-soft">
            Privacidad y soporte: <Mail />
          </p>
        </Section>
      </Shell>
    );
  }

  return (
    <Shell
      title="Privacy policy"
      updated="Last updated: December 30, 2026"
      footer={
        <Link href="/" className="underline-offset-2 hover:underline">
          ← Back home
        </Link>
      }
    >
      <p className="text-ink-soft">
        This policy describes how <strong className="text-ink">Cavatale</strong>{" "}
        (cavatale.com) handles information from people who use the app. By
        creating an account or using the service, you accept these practices.
      </p>
      <Section heading="1. Who is responsible">
        <p className="text-ink-soft">
          The operator of Cavatale is responsible for this data. For privacy
          requests: <Mail />.
        </p>
      </Section>
      <Section heading="2. What we collect">
        <ul className="list-disc space-y-1.5 pl-5 text-ink-soft">
          <li>
            <strong className="text-ink">Account:</strong> email, display name,
            and, if you sign in with Google, the basic details Google shares
            under the permissions you allow.
          </li>
          <li>
            <strong className="text-ink">Cellar:</strong> bottles, where they
            sit, ratings, notes, label photos, and the history you record.
          </li>
          <li>
            <strong className="text-ink">Public cellar:</strong> if you turn it
            on, your name, handle, country, city, bio, and wines (no prices, no
            map) can be seen by anyone with your link.
          </li>
          <li>
            <strong className="text-ink">App use:</strong> which screens and
            features are used (for example, opening the trial or telling a
            story), your language, the site you came from, and a random number
            kept in your browser. If you are signed in, it is linked to your
            account. We do not record the names of your wines there, and your
            IP address is only kept as a code. If your browser asks not to be
            tracked (Do Not Track), we record none of this.
          </li>
          <li>
            <strong className="text-ink">Daily limits:</strong> we count AI
            requests per day, per account or connection, to prevent abuse.
          </li>
        </ul>
      </Section>
      <Section heading="3. Why we use it">
        <ul className="list-disc space-y-1.5 pl-5 text-ink-soft">
          <li>To create and keep your account and your cellar.</li>
          <li>To generate AI stories and ratings from the bottle details you provide.</li>
          <li>If you made the cellar public, to show your profile and wines to anyone with the link. Your email is not shown.</li>
          <li>To learn which features help, and to keep the product secure and working.</li>
          <li>To write to you about the service when needed, for example to reset a password.</li>
        </ul>
      </Section>
      <Section heading="4. Sign in with Google">
        <p className="text-ink-soft">
          If you continue with Google, Google confirms who you are and gives us
          the minimum needed to open your session. That use also follows{" "}
          <a
            href="https://policies.google.com/privacy"
            target="_blank"
            rel="noopener noreferrer"
            className="text-ink underline-offset-2 hover:underline"
          >
            Google’s privacy policy
          </a>
          . You can revoke access from your Google account.
        </p>
      </Section>
      <Section heading="5. Processors and storage">
        <p className="text-ink-soft">
          We use providers to host the app and the database. Your data stays
          tied to your account, with access controls. Label photos are stored
          with your account.
        </p>
        <ul className="list-disc space-y-1.5 pl-5 text-ink-soft">
          <li><strong className="text-ink">Vercel</strong> hosts the app, and <strong className="text-ink">Supabase</strong> the database, accounts, and photos.</li>
          <li>
            <strong className="text-ink">Google (Gemini) and Moonshot AI (Kimi)</strong>{" "}
            read the label photos you scan and write the stories, prices,
            ratings, and pairings. They receive the photo or the wine’s
            details, the country for the price, and what you type when you
            correct a story or ask for a pairing. We do not send them your name
            or email, so please don’t type them there. These providers may
            process the data outside your country.
          </li>
          <li><strong className="text-ink">FormSubmit</strong> emails us the notices of new accounts and the messages you write to us. It receives your name, email, and message.</li>
        </ul>
        <p className="text-ink-soft">
          A wine’s record (story, sources, rating, and market price) may be
          reused when someone else looks up the same wine. It does not include
          your name, your notes, or what you paid.
        </p>
      </Section>
      <Section heading="6. Sharing">
        <p className="text-ink-soft">
          We do not sell personal data. We share information only with you,
          with anyone who has your link if you made the cellar public, with
          providers who run the service, and when the law requires it. The map,
          prices, and purchase details are not published.
        </p>
      </Section>
      <Section heading="7. How long we keep it">
        <p className="text-ink-soft">
          We keep information while the account is active, or as long as the
          service and the law require. You can delete your account in the app
          (More, Delete my account) or ask for it at <Mail />. Your cellar,
          notes, photos, history, and profile are deleted. Usage data is no
          longer tied to your account, and the shared wine records stay.
        </p>
      </Section>
      <Section heading="8. Your rights">
        <p className="text-ink-soft">
          Where the law gives you the right, you can ask to access, correct, or
          delete your data, or to close the account. Write to the address above.
        </p>
      </Section>
      <Section heading="9. Children">
        <p className="text-ink-soft">
          Cavatale is for adults. It is not meant for anyone under the legal
          drinking age. If you believe a child gave us data, write to us and we
          will delete it.
        </p>
      </Section>
      <Section heading="10. Changes">
        <p className="text-ink-soft">
          We may update this policy. The “last updated” date will change.
          Continuing to use the service after we publish an update means you
          have seen the current version.
        </p>
      </Section>
      <Section heading="11. Contact">
        <p className="text-ink-soft">
          Privacy and support: <Mail />
        </p>
      </Section>
    </Shell>
  );
}
