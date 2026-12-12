import React, { useEffect, useState } from "react";
import { Megaphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/hooks/use-language";
import { api } from "@/lib/api";

const MAX_LEN = 400;

/** Today's announcement: one short message every staff member reads in their WhatsApp morning brief today. */
export const DailyAnnouncementCard: React.FC = () => {
  const { t } = useLanguage();
  const { toast } = useToast();
  const [text, setText] = useState("");
  const [saved, setSaved] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api
      .getDailyAnnouncement()
      .then((d) => {
        if (cancelled) return;
        setText(d.text);
        setSaved(d.text);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const save = async (next: string) => {
    setBusy(true);
    try {
      const d = await api.saveDailyAnnouncement(next);
      setText(d.text);
      setSaved(d.text);
      toast({ title: t(d.text ? "announcements.daily.saved" : "announcements.daily.cleared") });
    } catch (e) {
      toast({ title: e instanceof Error ? e.message : t("announcements.daily.error"), variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="mb-6" data-testid="daily-announcement-card">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <Megaphone className="h-4 w-4" aria-hidden />
          {t("announcements.daily.title")}
        </CardTitle>
        <p className="text-sm text-gray-600">{t("announcements.daily.hint")}</p>
      </CardHeader>
      <CardContent className="space-y-3">
        <Textarea
          value={text}
          maxLength={MAX_LEN}
          rows={2}
          onChange={(e) => setText(e.target.value)}
          placeholder={t("announcements.daily.placeholder")}
          aria-label={t("announcements.daily.title")}
        />
        <div className="flex items-center gap-2">
          <Button type="button" size="sm" disabled={busy || text.trim() === saved.trim()} onClick={() => void save(text)}>
            {t("announcements.daily.save")}
          </Button>
          {saved ? (
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void save("")}>
              {t("announcements.daily.clear")}
            </Button>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
};

export default DailyAnnouncementCard;
