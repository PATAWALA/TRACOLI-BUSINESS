"use client";

import {
  useState,
  useEffect,
  useRef,
  type DragEvent,
  type ChangeEvent,
  type ReactNode,
} from "react";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  UploadCloud,
  X,
  Link2,
  Check,
  Loader2,
  Package,
} from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { FLAT_DESTINATIONS } from "@/data/logistics/destinations";
import { CONTACT } from "@/data/config/contact";
import { waLink } from "@/data/shared/helpers";
import {
  cancelWhatsAppTab,
  openWhatsAppTab,
  sendToWhatsApp,
} from "@/lib/whatsapp-redirect";

type Step = 1 | 2;

const STEP_LABELS = ["Le produit", "Votre contact"];

const inputCls =
  "w-full min-h-[52px] rounded-xl border border-ink-200 bg-white px-4 py-3.5 text-sm text-ink-900 outline-none transition-colors placeholder:text-ink-400 focus:border-tracoli-500 focus:ring-4 focus:ring-tracoli-500/10";

export default function SourcingWizard() {
  const searchParams = useSearchParams();

  const [step, setStep] = useState<Step>(1);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [code, setCode] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [productId, setProductId] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [trap, setTrap] = useState("");

  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [productUrl, setProductUrl] = useState("");
  const [prefilledProduct, setPrefilledProduct] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState("");
  const [destinationId, setDestinationId] = useState(FLAT_DESTINATIONS[0].id);
  const [whatsapp, setWhatsapp] = useState("");

  useEffect(() => {
    const productName = searchParams.get("sourcing-product");
    const productImageUrl = searchParams.get("sourcing-product-url");

    setProductId(searchParams.get("sourcing-product-id"));
    if (productName) setPrefilledProduct(productName);
    if (productImageUrl) setImagePreview(productImageUrl);
  }, [searchParams]);

  const destination =
    FLAT_DESTINATIONS.find((d) => d.id === destinationId) ??
    FLAT_DESTINATIONS[0];

  const handleFile = (file: File | undefined) => {
    if (!file || !file.type.startsWith("image/")) return;
    setImagePreview(URL.createObjectURL(file));
    setImageFile(file);
    setPrefilledProduct(null);
    setProductId(null);
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    handleFile(e.dataTransfer.files?.[0]);
  };

  const onFileChange = (e: ChangeEvent<HTMLInputElement>) =>
    handleFile(e.target.files?.[0] ?? undefined);

  const canProceed = () => {
    if (step === 1) return true;
    return name.trim() !== "" && whatsapp.trim() !== "";
  };

  const next = () => setStep((s) => Math.min(2, s + 1) as Step);
  const back = () => setStep((s) => Math.max(1, s - 1) as Step);

  /** Enregistre la demande dans Supabase (+ alerte admin) AVANT de proposer WhatsApp. */
  const submit = async () => {
    setSubmitting(true);
    setError("");
    // Onglet WhatsApp ouvert dans le geste du clic ; redirigé une fois la demande enregistrée.
    const waTab = openWhatsAppTab();
    try {
      const imageUrls: string[] = [];
      if (imageFile) {
        const ext = imageFile.name.split(".").pop() || "jpg";
        const path = `leads/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
        const { error: upErr } = await supabase.storage.from("files").upload(path, imageFile);
        if (!upErr) imageUrls.push(supabase.storage.from("files").getPublicUrl(path).data.publicUrl);
      } else if (imagePreview && imagePreview.startsWith("http")) {
        imageUrls.push(imagePreview);
      }

      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          whatsapp,
          email: email || undefined,
          productName: prefilledProduct || undefined,
          productId: productId || undefined,
          productUrl: productUrl || undefined,
          destinationCity: destination.city,
          destinationCountry: destination.country,
          imageUrls: imageUrls.length ? imageUrls : undefined,
          source: "sourcer",
          website: trap,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Erreur d'enregistrement.");
      setCode(data.code ?? "");
      setDone(true);
      sendToWhatsApp(waTab, waLink(summary(data.code ?? "")));
    } catch (e) {
      cancelWhatsAppTab(waTab);
      setError(e instanceof Error ? e.message : "Erreur d'enregistrement. Réessayez.");
    } finally {
      setSubmitting(false);
    }
  };

  const reset = () => {
    setDone(false);
    setStep(1);
    setImagePreview(null);
    setProductUrl("");
    setPrefilledProduct(null);
    setName("");
    setWhatsapp("");
    setEmail("");
    setImageFile(null);
    setProductId(null);
    setCode("");
    setError("");
  };

  const summary = (ref: string = code) => {
    return (
      `Bonjour ${CONTACT.manager},\n\n` +
      `DEMANDE DE SOURCING — ${CONTACT.brand}\n` +
      (ref ? `Réf. : ${ref}\n` : "") +
      `\n` +
      (prefilledProduct ? `Produit : ${prefilledProduct}\n` : "") +
      `Produit (URL) : ${productUrl || "-"}\n` +
      `Nom : ${name}\n` +
      `Destination : ${destination.city} (${destination.country})\n` +
      `WhatsApp : ${whatsapp}\n`
    );
  };

  if (done) {
    return (
      <Shell id="sourcing" variant="alt">
        <div className="rounded-3xl border border-emerald-200 bg-emerald-50/60 p-8 text-center sm:p-12">
          <span className="mx-auto grid size-16 place-items-center rounded-2xl bg-emerald-100">
            <Check className="size-8 text-emerald-600" strokeWidth={3} />
          </span>
          <h3 className="mt-6 text-2xl font-extrabold tracking-tight text-ink-900">
            Demande enregistrée
          </h3>
          <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-ink-600">
            {code && (<><span className="font-mono font-bold text-ink-900">{code}</span> — </>)}Un acheteur TRACOLI analyse votre demande et revient vers vous sous 24 heures. Nous prendrons en charge toutes les vérifications nécessaires.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
            <a
              href={waLink(summary())}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[52px] items-center justify-center rounded-xl bg-tracoli-500 px-6 py-3.5 text-sm font-bold text-white shadow-[var(--shadow-red)] hover:bg-tracoli-600"
            >
              Renvoyer sur WhatsApp
            </a>
            <button
              onClick={reset}
              className="inline-flex min-h-[52px] items-center justify-center rounded-xl border border-ink-200 bg-white px-6 py-3.5 text-sm font-semibold text-ink-700 hover:bg-ink-50"
            >
              Nouvelle demande
            </button>
          </div>
        </div>
      </Shell>
    );
  }

  return (
    <Shell id="sourcing" variant="alt">
      <div className="rounded-3xl border border-ink-200 bg-white p-6 shadow-card-lg sm:p-8 lg:p-10">
        <div className="mb-8">
          <div className="mb-3 flex items-center justify-between text-xs font-bold tracking-wide uppercase">
            <span className="text-tracoli-500">Étape {step} sur 2</span>
            <span className="text-ink-500">{STEP_LABELS[step - 1]}</span>
          </div>
          <div className="flex gap-1.5">
            {[1, 2].map((n) => (
              <div
                key={n}
                className={`h-1.5 flex-1 rounded-full transition-colors duration-500 ${
                  n <= step ? "bg-tracoli-500" : "bg-ink-200"
                }`}
              />
            ))}
          </div>
        </div>

        <>
          <div key={step} className="anim-in">
            {step === 1 && (
              <div>
                <h3 className="text-xl font-extrabold tracking-tight text-ink-900 sm:text-2xl">
                  Quel produit souhaitez-vous sourcer ?
                </h3>
                <p className="mt-2 text-sm text-ink-500">
                  Envoyez-nous une photo ou un lien. Nous nous occupons de toutes les vérifications et contraintes techniques.
                </p>

                {prefilledProduct && (
                  <div className="mt-5 flex items-center gap-3 rounded-2xl border border-tracoli-200 bg-tracoli-50 p-4">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white text-tracoli-500">
                      <Package className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold tracking-wide text-tracoli-600 uppercase">
                        Produit sélectionné
                      </p>
                      <p className="truncate text-sm font-extrabold text-ink-900">
                        {prefilledProduct}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setPrefilledProduct(null);
                        setImagePreview(null);
                      }}
                      className="grid size-7 shrink-0 place-items-center rounded-full bg-white text-ink-400 transition-colors hover:text-ink-700"
                      aria-label="Retirer"
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                )}

                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={onDrop}
                  onClick={() => fileRef.current?.click()}
                  className={`mt-5 cursor-pointer rounded-2xl border-2 border-dashed p-6 text-center transition-all ${
                    dragging
                      ? "border-tracoli-500 bg-tracoli-50"
                      : "border-ink-200 bg-ink-50 hover:border-ink-300 hover:bg-ink-100/60"
                  }`}
                >
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={onFileChange}
                  />

                  {imagePreview ? (
                    <div className="relative mx-auto aspect-square w-full max-w-[200px] overflow-hidden rounded-xl border border-ink-200">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={imagePreview}
                        alt="Aperçu produit"
                        className="size-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setImagePreview(null);
                          setPrefilledProduct(null);
                        }}
                        className="absolute top-2 right-2 grid size-7 place-items-center rounded-full bg-ink-900/80 text-white backdrop-blur"
                      >
                        <X className="size-3.5" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-white text-tracoli-500 shadow-sm">
                        <UploadCloud className="size-5" />
                      </span>
                      <p className="mt-4 text-sm font-bold text-ink-900">
                        Glissez une photo ici
                      </p>
                      <p className="mt-1 text-sm text-ink-500">
                        ou cliquez pour parcourir · JPG, PNG jusqu&apos;à 5 Mo
                      </p>
                    </>
                  )}
                </div>

                <div className="mt-5">
                  <label className="mb-2 block text-xs font-bold tracking-wide text-ink-500 uppercase">
                    Lien du produit{" "}
                    <span className="text-ink-400 normal-case">(optionnel)</span>
                  </label>
                  <div className="relative">
                    <Link2 className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-ink-400" />
                    <input
                      type="url"
                      value={productUrl}
                      onChange={(e) => setProductUrl(e.target.value)}
                      placeholder="https://www.alibaba.com/..."
                      className={`${inputCls} pl-11`}
                    />
                  </div>
                </div>

                <p className="mt-5 flex items-start gap-2 rounded-xl bg-ink-50 p-3 text-sm leading-relaxed text-ink-500">
                  <Package className="mt-0.5 size-3.5 shrink-0 text-tracoli-500" />
                  Pas besoin de préciser les contraintes techniques. Nos équipes vérifient la nature du produit, les restrictions de transport et les formalités douanières.
                </p>
              </div>
            )}

            {step === 2 && (
              <div>
                <h3 className="text-xl font-extrabold tracking-tight text-ink-900 sm:text-2xl">
                  Comment vous joindre ?
                </h3>
                <p className="mt-2 text-sm text-ink-500">
                  Nous revenons vers vous sous 24 heures avec une cotation sourcing.
                </p>

                <div className="mt-6 space-y-5">
                  <div>
                    <label className="mb-2 block text-xs font-bold tracking-wide text-ink-500 uppercase">
                      Nom complet
                    </label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="ex : Jean Mukendi"
                      className={inputCls}
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-xs font-bold tracking-wide text-ink-500 uppercase">
                      Ville de destination
                    </label>
                    <select
                      value={destinationId}
                      onChange={(e) => setDestinationId(e.target.value)}
                      className={`${inputCls} appearance-none`}
                    >
                      {FLAT_DESTINATIONS.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.city} — {d.country} ({d.code})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-2 block text-xs font-bold tracking-wide text-ink-500 uppercase">
                      Numéro WhatsApp
                    </label>
                    <input
                      type="tel"
                      value={whatsapp}
                      onChange={(e) => setWhatsapp(e.target.value)}
                      placeholder="+257 69 03 27 65"
                      className={inputCls}
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-xs font-bold tracking-wide text-ink-500 uppercase">
                      Email <span className="font-medium normal-case">(facultatif)</span>
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="vous@exemple.com"
                      className={inputCls}
                    />
                  </div>

                  <input
                    type="text"
                    name="website"
                    value={trap}
                    onChange={(e) => setTrap(e.target.value)}
                    tabIndex={-1}
                    autoComplete="off"
                    aria-hidden="true"
                    className="absolute -left-[9999px] h-0 w-0 opacity-0"
                  />

                  {error && (
                    <p className="rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
                      {error}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        </>

        <div className="mt-8 flex items-center justify-between gap-3 border-t border-ink-200 pt-6">
          <button
            type="button"
            onClick={back}
            disabled={step === 1}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-ink-500 transition-colors hover:text-ink-900 disabled:pointer-events-none disabled:opacity-0"
          >
            <ArrowLeft className="size-3.5" />
            Retour
          </button>

          {step < 2 ? (
            <button
              type="button"
              onClick={next}
              disabled={!canProceed()}
              className="inline-flex min-h-[52px] items-center gap-2 rounded-xl bg-tracoli-500 px-5 py-3 text-sm font-bold text-white shadow-[var(--shadow-red)] transition-all hover:bg-tracoli-600 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Continuer
              <ArrowRight className="size-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={submit}
              disabled={!canProceed() || submitting}
              className="inline-flex min-h-[52px] items-center gap-2 rounded-xl bg-tracoli-500 px-5 py-3 text-sm font-bold text-white shadow-[var(--shadow-red)] transition-all hover:bg-tracoli-600 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" />
                  Envoi...
                </>
              ) : (
                <>
                  Demander une cotation Sourcing
                  <ArrowRight className="size-3.5" />
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </Shell>
  );
}

function Shell({
  children,
  id,
  variant,
}: {
  children: ReactNode;
  id: string;
  variant: "alt" | "base";
}) {
  return (
    <section
      id={id}
      className={`scroll-mt-24 py-12 pb-24 lg:scroll-mt-28 lg:py-20 lg:pb-20 ${
        variant === "alt" ? "bg-ink-50" : "bg-white"
      }`}
    >
      <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
        <div className="mb-8 text-center lg:mb-10">
          <h2 className="text-3xl leading-[1.15] font-extrabold tracking-tight text-ink-900 text-balance sm:text-4xl">
            Faites sourcer votre produit en 2 étapes
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-base leading-relaxed text-ink-700 lg:text-lg">
            Décrivez votre besoin. Nous identifions le fournisseur, vérifions la qualité et gérons l&apos;expédition.
          </p>
        </div>
        {children}
      </div>
    </section>
  );
}
