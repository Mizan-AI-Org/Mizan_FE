import React, { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useAuth } from "@/hooks/use-auth";
import BrandLogo from "@/components/BrandLogo";
import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";
import { API_BASE } from "@/lib/api";

const COPY = {
  pending: {
    en: {
      title: "Waiting for approval",
      body: "Thanks for signing up. The Mizan team will review your business shortly. You can leave this page open — we'll refresh automatically.",
      contact: "Questions? hello@heymizan.ai",
    },
    fr: {
      title: "En attente d'approbation",
      body: "Merci pour votre inscription. L'équipe Mizan examine votre entreprise. Cette page se met à jour automatiquement.",
      contact: "Questions ? hello@heymizan.ai",
    },
    ar: {
      title: "بانتظار الموافقة",
      body: "شكراً لتسجيلكم. سيقوم فريق ميزان بمراجعة نشاطكم قريباً. ستُحدَّث هذه الصفحة تلقائياً.",
      contact: "أسئلة؟ hello@heymizan.ai",
    },
  },
  declined: {
    en: {
      title: "Signup not approved",
      body: "We could not approve this account. Contact us if you think this is a mistake.",
      contact: "hello@heymizan.ai",
    },
    fr: {
      title: "Inscription non approuvée",
      body: "Nous n'avons pas pu approuver ce compte. Contactez-nous si vous pensez qu'il s'agit d'une erreur.",
      contact: "hello@heymizan.ai",
    },
    ar: {
      title: "لم تُوافق على التسجيل",
      body: "لم نتمكن من الموافقة على هذا الحساب. تواصلوا معنا إن كان هناك خطأ.",
      contact: "hello@heymizan.ai",
    },
  },
  suspended: {
    en: {
      title: "Account paused",
      body: "This business account is paused. Contact Mizan to restore access.",
      contact: "hello@heymizan.ai",
    },
    fr: {
      title: "Compte en pause",
      body: "Ce compte entreprise est en pause. Contactez Mizan pour rétablir l'accès.",
      contact: "hello@heymizan.ai",
    },
    ar: {
      title: "الحساب متوقف",
      body: "حساب هذا النشاط متوقف. تواصلوا مع ميزان لاستعادة الوصول.",
      contact: "hello@heymizan.ai",
    },
  },
} as const;

export default function AccountStatusPage() {
  const { user, logout } = useAuth();
  const { i18n } = useTranslation();
  const lang = (["en", "fr", "ar"].includes(i18n.language.slice(0, 2)) ? i18n.language.slice(0, 2) : "en") as "en" | "fr" | "ar";
  const state = (user?.access_state === "declined" || user?.access_state === "suspended"
    ? user.access_state
    : "pending") as keyof typeof COPY;
  const text = COPY[state][lang];

  useEffect(() => {
    if (state !== "pending") return;
    const id = window.setInterval(() => {
      void fetch(`${API_BASE}/auth/me/`, {
        headers: { Authorization: `Bearer ${localStorage.getItem("access_token")}` },
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((body) => {
          const u = body?.user || body?.data;
          if (u?.access_state === "open") window.location.assign("/onboarding");
        })
        .catch(() => {});
    }, 30_000);
    return () => window.clearInterval(id);
  }, [state]);

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-slate-950 px-6 text-center text-white">
      <BrandLogo size="md" className="mb-8" />
      <h1 className="text-2xl font-bold">{text.title}</h1>
      <p className="mt-3 max-w-md text-slate-300">{text.body}</p>
      <p className="mt-4 text-sm text-slate-400">{text.contact}</p>
      {state === "pending" ? (
        <div className="mt-6 flex items-center gap-2 text-sm text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin" />
          Checking for approval…
        </div>
      ) : null}
      <Button type="button" variant="outline" className="mt-8" onClick={() => void logout()}>
        Sign out
      </Button>
    </div>
  );
}