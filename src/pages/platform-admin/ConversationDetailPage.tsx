import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useInfiniteQuery, useMutation } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { Loader2 } from "lucide-react";
import AgentConversationThread, { type MessageViewMode } from "@/components/platform-admin/AgentConversationThread";
import OpsBackNav from "@/components/platform-admin/OpsBackNav";
import { Choice, PageState } from "@/components/platform-admin/opsUi";
import { opsBad, opsBtnGhost, opsCard, opsLink, opsMuted, opsPage, opsSubtitle, opsTitle } from "@/components/platform-admin/opsStyles";
import { conversationLikelyNonEnglish, opsUserMessagePlainText, plainMessage } from "@/lib/opsConversationMessage";
import { plural } from "@/lib/opsFormat";
import { channelName, personName } from "@/lib/opsPeople";
import { platformApi, type PlatformAgentTurn } from "@/lib/platformApi";

type Segment = { id: string; text: string };
const segmentsOf = (turns: PlatformAgentTurn[]): Segment[] => turns.flatMap((t) => [
  { id: `${t.id}-input`, text: opsUserMessagePlainText(t.input_text || "").trim() },
  { id: `${t.id}-response`, text: plainMessage(t.response_text) },
]).filter((s) => s.text);

export default function ConversationDetailPage() {
  const { conversationId = "" } = useParams();
  // Another chat is another page: its language, translations and place on the page start again.
  return <Chat key={conversationId} id={conversationId} />;
}

function Chat({ id }: { id: string }) {
  const { data, error, refetch, hasNextPage, isFetchingNextPage, fetchNextPage, isFetchNextPageError } = useInfiniteQuery({
    queryKey: ["platform-agent-conversation", id],
    queryFn: ({ pageParam }) => platformApi.agentConversation(id, pageParam ? { before: pageParam } : undefined),
    initialPageParam: "",
    getNextPageParam: (last) => (last.has_more ? last.turns[0]?.id : undefined),
    enabled: !!id,
    refetchOnWindowFocus: false,
  });
  // Each page is in reading order, and every further page is older than the one before.
  const turns = useMemo(() => (data ? [...data.pages].reverse().flatMap((p) => p.turns) : []), [data]);
  const [chosen, setChosen] = useState<MessageViewMode | null>(null);
  const foreign = useMemo(() => conversationLikelyNonEnglish(turns), [turns]);
  const mode: MessageViewMode = chosen ?? (foreign ? "english" : "original");

  const [english, setEnglish] = useState<Record<string, { text_en: string; source_language?: string }>>({});
  const asked = useRef(new Set<string>());
  const [available, setAvailable] = useState(true);
  const translate = useMutation({
    mutationFn: (segments: Segment[]) => platformApi.agentTranslate(segments),
    onSuccess: (result) => {
      setAvailable(result.service_available);
      setEnglish((old) => ({ ...old, ...Object.fromEntries(result.segments.map((s) => [s.id, { text_en: s.text_en, source_language: s.source_language }])) }));
    },
    onError: (_e, segments) => segments.forEach((s) => asked.current.delete(s.id)),
  });
  const { mutate } = translate;
  useEffect(() => {
    if (mode !== "english") return;
    const missing = segmentsOf(turns).filter((s) => !asked.current.has(s.id));
    if (!missing.length) return;
    missing.forEach((s) => asked.current.add(s.id));
    mutate(missing);
  }, [mode, turns, mutate]);

  // Open on the newest message. Loading older ones keeps what is being read in place.
  const box = useRef<HTMLDivElement>(null);
  const opened = useRef(false);
  const below = useRef<number | null>(null);
  useLayoutEffect(() => {
    const page = box.current?.closest("main");
    if (!page || !turns.length) return;
    if (!opened.current) {
      opened.current = true;
      page.scrollTop = page.scrollHeight;
    } else if (below.current !== null) {
      page.scrollTop = page.scrollHeight - below.current;
      below.current = null;
    }
  }, [turns]);
  // The translation arrives later and is a different length: stay on the newest message until the reader moves.
  const moved = useRef(false);
  useEffect(() => {
    const page = box.current?.closest("main");
    if (!page) return;
    const mark = () => { moved.current = true; };
    for (const event of ["wheel", "touchmove", "keydown"]) page.addEventListener(event, mark, { passive: true });
    return () => { for (const event of ["wheel", "touchmove", "keydown"]) page.removeEventListener(event, mark); };
  }, [turns.length]);
  useLayoutEffect(() => {
    const page = box.current?.closest("main");
    if (page && !moved.current && data?.pages.length === 1) page.scrollTop = page.scrollHeight;
  }, [english, data?.pages.length]);

  const older = () => {
    const page = box.current?.closest("main");
    below.current = page ? page.scrollHeight - page.scrollTop : null;
    void fetchNextPage();
  };

  if (!data || (error && !isFetchNextPageError)) return <div className={opsPage}><PageState error={error} onRetry={refetch} /></div>;
  const chat = data.pages[0];
  return (
    <div ref={box} className={opsPage}>
      <OpsBackNav to="/admin/agent/conversations" label="Chats with Miya" />
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className={opsTitle}>Chat with {personName(turns.find((t) => t.user_name)?.user_name)}</h2>
          <p className={opsSubtitle}>
            {plural(chat.turn_count, "answer")} on {channelName(chat.channel)}
            {chat.restaurant_name ? <>, <Link to={`/admin/tenants/${chat.restaurant_id}`} className={opsLink}>{chat.restaurant_name}</Link></> : null}
          </p>
        </div>
        <div className="space-y-1">
          <Choice<MessageViewMode> label="Message language" value={mode} onChange={setChosen} options={[{ value: "english", label: "In English" }, { value: "original", label: "As written" }]} />
          <p role="status" className={opsMuted}>
            {mode !== "english" ? "" : translate.isPending ? "Translating" : !available ? "The translation is not working right now, so you see the original." : ""}
          </p>
        </div>
      </header>
      {translate.error && mode === "english" ? <p role="alert" className={opsBad}>The translation failed: {(translate.error as Error).message}</p> : null}
      <div className={`${opsCard} p-4 sm:p-6`}>
        {hasNextPage ? (
          <div className="mb-8 text-center">
            <button type="button" className={opsBtnGhost} disabled={isFetchingNextPage} onClick={older}>
              {isFetchingNextPage ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}Load older messages
            </button>
            <p className={`mt-2 ${opsMuted}`}>{turns.length} of {chat.turn_count} shown</p>
            {isFetchNextPageError ? <p role="alert" className={`${opsBad} mt-2`}>{(error as Error).message}</p> : null}
          </div>
        ) : turns.length ? <p className={`mb-8 text-center ${opsMuted}`}>This is where the chat starts.</p> : <p className={opsMuted}>No messages.</p>}
        <AgentConversationThread turns={turns} viewMode={mode} translations={english} />
      </div>
    </div>
  );
}
