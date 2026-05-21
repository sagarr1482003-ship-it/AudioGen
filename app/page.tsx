"use client";

import { useState, useRef } from "react";

type ContentType = "narration" | "ad_read" | "explainer";

type ScriptBlock = {
  id: string;
  text: string;
  tags: string[];
};

// Only officially supported ElevenLabs v3 audio tags
const EMOTION_TAGS = [
  { label: "Sad", tag: "sad" },
  { label: "Angry", tag: "angry" },
  { label: "Happy", tag: "happily" },
  { label: "Sorrowful", tag: "sorrowful" },
  { label: "Excited", tag: "excited" },
  { label: "Tired", tag: "tired" },
];

const DELIVERY_TAGS = [
  { label: "Whisper", tag: "whispers" },
  { label: "Shout", tag: "shouts" },
  { label: "Pause", tag: "pause" },
  { label: "Rushed", tag: "rushed" },
  { label: "Drawn out", tag: "drawn out" },
  { label: "Dramatic", tag: "dramatic tone" },
];

const REACTION_TAGS = [
  { label: "Laughs", tag: "laughs" },
  { label: "Sighs", tag: "sighs" },
  { label: "Clears throat", tag: "clears throat" },
  { label: "Laughs softly", tag: "laughs softly" },
];

const TAG_CATEGORIES: { name: string; tags: typeof EMOTION_TAGS }[] = [
  { name: "Emotion", tags: EMOTION_TAGS },
  { name: "Delivery", tags: DELIVERY_TAGS },
  { name: "Reactions", tags: REACTION_TAGS },
];

function getCategoryForTag(tag: string): string | null {
  for (const cat of TAG_CATEGORIES) {
    if (cat.tags.some((t) => t.tag === tag)) return cat.name;
  }
  return null;
}

function getTagsInCategory(category: string): string[] {
  const cat = TAG_CATEGORIES.find((c) => c.name === category);
  return cat ? cat.tags.map((t) => t.tag) : [];
}

function parseScriptToBlocks(script: string): ScriptBlock[] {
  const paragraphs = script.split(/\n\n+/).filter((p) => p.trim());
  return paragraphs.map((para, i) => {
    const existingTags: string[] = [];
    let text = para;
    let match;
    while ((match = text.match(/^\[([^\]]+)\]\s*/))) {
      existingTags.push(match[1]);
      text = text.slice(match[0].length);
    }
    return { id: `block-${i}`, text, tags: existingTags };
  });
}

function blocksToScript(blocks: ScriptBlock[]): string {
  return blocks
    .map((block) => {
      const tagStr = block.tags.map((t) => `[${t}]`).join("");
      return tagStr ? `${tagStr} ${block.text}` : block.text;
    })
    .join("\n\n");
}

export default function Home() {
  const [contentType, setContentType] = useState<ContentType>("narration");
  const [brief, setBrief] = useState("");
  const [blocks, setBlocks] = useState<ScriptBlock[]>([]);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [loadingScript, setLoadingScript] = useState(false);
  const [loadingAudio, setLoadingAudio] = useState(false);
  const [error, setError] = useState("");
  const [stability, setStability] = useState(0.25);
  const [similarity, setSimilarity] = useState(0.8);
  const [style, setStyle] = useState(0.6);
  const [editMode, setEditMode] = useState(false);
  const [selectedBlock, setSelectedBlock] = useState<string | null>(null);
  const [editingBlock, setEditingBlock] = useState<string | null>(null);

  // Voice tester state
  const [testerText, setTesterText] = useState("");
  const [testerTags, setTesterTags] = useState<string[]>([]);
  const [testerAudioUrl, setTesterAudioUrl] = useState<string | null>(null);
  const [testerLoading, setTesterLoading] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);

  const audioRef = useRef<HTMLAudioElement>(null);
  const testerAudioRef = useRef<HTMLAudioElement>(null);

  const voiceId = "Fc4yFAIxaZuESXUh34xD";

  const generateScript = async () => {
    if (!brief.trim()) return;
    setLoadingScript(true);
    setError("");
    setBlocks([]);
    setAudioUrl(null);
    setSelectedBlock(null);
    setEditMode(false);
    setTesterText("");
    setTesterTags([]);
    setTesterAudioUrl(null);

    try {
      const res = await fetch("/api/generate-script", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brief, contentType }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setBlocks(parseScriptToBlocks(data.script));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to generate script");
    } finally {
      setLoadingScript(false);
    }
  };

  const toggleTag = (blockId: string, tag: string) => {
    setBlocks((prev) =>
      prev.map((block) => {
        if (block.id !== blockId) return block;
        const has = block.tags.includes(tag);
        if (has) {
          return { ...block, tags: block.tags.filter((t) => t !== tag) };
        }
        // Remove any other tag from the same category, then add this one
        const category = getCategoryForTag(tag);
        const categoryTags = category ? getTagsInCategory(category) : [];
        const filtered = block.tags.filter((t) => !categoryTags.includes(t));
        return { ...block, tags: [...filtered, tag] };
      })
    );
  };

  const updateBlockText = (blockId: string, text: string) => {
    setBlocks((prev) =>
      prev.map((block) => (block.id === blockId ? { ...block, text } : block))
    );
  };

  const generateAudio = async () => {
    const script = blocksToScript(blocks);
    if (!script.trim()) return;
    setLoadingAudio(true);
    setError("");
    setAudioUrl(null);

    try {
      const res = await fetch("/api/generate-audio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ script, voiceId, stability, similarity, style }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to generate audio");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      setAudioUrl(url);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to generate audio");
    } finally {
      setLoadingAudio(false);
    }
  };

  const previewTesterAudio = async () => {
    if (!testerText.trim()) return;
    setTesterLoading(true);
    setTesterAudioUrl(null);

    const tagStr = testerTags.map((t) => `[${t}]`).join("");
    const script = tagStr ? `${tagStr} ${testerText}` : testerText;

    try {
      const res = await fetch("/api/generate-audio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ script, voiceId, stability, similarity, style }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to preview audio");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      setTesterAudioUrl(url);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Preview failed");
    } finally {
      setTesterLoading(false);
    }
  };

  const toggleTesterTag = (tag: string) => {
    setTesterTags((prev) => {
      if (prev.includes(tag)) return prev.filter((t) => t !== tag);
      // Remove any other tag from the same category, then add this one
      const category = getCategoryForTag(tag);
      const categoryTags = category ? getTagsInCategory(category) : [];
      const filtered = prev.filter((t) => !categoryTags.includes(t));
      return [...filtered, tag];
    });
    setTesterAudioUrl(null);
  };

  const handleDragStart = (e: React.DragEvent, text: string) => {
    e.dataTransfer.setData("text/plain", text);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const text = e.dataTransfer.getData("text/plain");
    if (text.trim()) {
      setTesterText(text.trim());
      setTesterTags([]);
      setTesterAudioUrl(null);
    }
  };

  const downloadAudio = () => {
    if (!audioUrl) return;
    const a = document.createElement("a");
    a.href = audioUrl;
    a.download = `audiogen-${contentType}-${Date.now()}.mp3`;
    a.click();
  };

  const contentTypes: { key: ContentType; label: string }[] = [
    { key: "narration", label: "Narration" },
    { key: "ad_read", label: "Ad Read" },
    { key: "explainer", label: "Explainer" },
  ];

  const selectedBlockData = blocks.find((b) => b.id === selectedBlock);

  // Input screen
  if (blocks.length === 0) {
    return (
      <main className="min-h-screen flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-2xl space-y-8">
          <div className="space-y-2">
            <h1 className="text-3xl font-semibold tracking-tight">AudioGen</h1>
            <p className="text-muted text-sm">
              Describe your video. Get a production-ready script and audio.
            </p>
          </div>

          <div className="flex gap-2">
            {contentTypes.map(({ key, label }) => (
              <button
                key={key}
                onClick={() => setContentType(key)}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                  contentType === key
                    ? "bg-accent text-black"
                    : "bg-card text-muted hover:text-foreground border border-border"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="space-y-3">
            <textarea
              value={brief}
              onChange={(e) => setBrief(e.target.value)}
              placeholder="Describe what your video is about... e.g. 'A 60-second intro for a minimalist productivity app targeting remote workers'"
              rows={5}
              className="w-full bg-card border border-border rounded-lg px-4 py-3 text-sm placeholder:text-muted/60 resize-none focus:border-accent"
            />
            <button
              onClick={generateScript}
              disabled={loadingScript || !brief.trim()}
              className="w-full bg-accent hover:bg-accent-hover disabled:opacity-40 disabled:cursor-not-allowed text-black font-medium py-3 rounded-lg text-sm transition-colors"
            >
              {loadingScript ? (
                <span className="flex items-center justify-center gap-2">
                  <Spinner /> Generating Script...
                </span>
              ) : (
                "Generate Script"
              )}
            </button>
          </div>

          {error && (
            <div className="bg-red-950/50 border border-red-900 text-red-300 text-sm px-4 py-3 rounded-lg">
              {error}
            </div>
          )}
        </div>
      </main>
    );
  }

  // Workspace screen
  return (
    <main className="min-h-screen px-6 py-8">
      <div className={editMode ? "max-w-6xl mx-auto space-y-6" : "max-w-4xl mx-auto space-y-6"}>
        {/* Top bar */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <h1 className="text-lg font-semibold tracking-tight">AudioGen</h1>
            <span className="text-[11px] text-muted bg-card border border-border px-2 py-0.5 rounded">
              {blocks.reduce((s, b) => s + b.text.split(/\s+/).length, 0)} words
            </span>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => { setEditMode(!editMode); setSelectedBlock(null); }}
              className={`text-xs px-3 py-1.5 rounded-lg font-medium transition-all ${
                editMode
                  ? "bg-accent text-black"
                  : "bg-card border border-border text-muted hover:text-foreground"
              }`}
            >
              {editMode ? "Done editing" : "Edit tone & voice"}
            </button>
            <button
              onClick={() => { setBlocks([]); setAudioUrl(null); setSelectedBlock(null); setEditMode(false); setTesterText(""); setTesterAudioUrl(null); }}
              className="text-xs text-muted hover:text-foreground transition-colors"
            >
              New
            </button>
          </div>
        </div>

        {/* Read mode */}
        {!editMode && (
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-6 items-start">
            {/* Transcript */}
            <div className="space-y-6">
              <div className="bg-card border border-border rounded-xl p-8">
                <p className="text-[10px] text-muted/60 uppercase tracking-wider mb-4">Drag a sentence to the tester</p>
                <div className="space-y-4">
                  {blocks.map((block) => (
                    <p
                      key={block.id}
                      draggable
                      onDragStart={(e) => handleDragStart(e, block.text)}
                      className="text-[15px] leading-[1.9] text-foreground/90 cursor-grab active:cursor-grabbing hover:bg-accent/5 rounded-lg px-3 py-2 -mx-3 transition-colors"
                    >
                      {block.text}
                    </p>
                  ))}
                </div>
              </div>

              {/* Generate + Player */}
              <button
                onClick={generateAudio}
                disabled={loadingAudio}
                className="w-full bg-accent hover:bg-accent-hover disabled:opacity-40 disabled:cursor-not-allowed text-black font-medium py-3 rounded-lg text-sm transition-colors"
              >
                {loadingAudio ? (
                  <span className="flex items-center justify-center gap-2">
                    <Spinner /> Generating Audio...
                  </span>
                ) : (
                  "Generate Audio"
                )}
              </button>

              {audioUrl && (
                <div className="flex items-center gap-3 bg-card border border-border rounded-lg p-4">
                  <audio ref={audioRef} src={audioUrl} controls className="flex-1" />
                  <button
                    onClick={downloadAudio}
                    className="shrink-0 border border-accent text-accent hover:bg-accent hover:text-black font-medium px-4 py-2 rounded-lg text-xs transition-colors"
                  >
                    Download
                  </button>
                </div>
              )}
            </div>

            {/* Voice Tester */}
            <div className="lg:sticky lg:top-8 space-y-4">
              <div
                onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
                onDragLeave={() => setIsDragOver(false)}
                onDrop={handleDrop}
                className={`bg-card border-2 border-dashed rounded-xl p-5 transition-all ${
                  isDragOver ? "border-accent bg-accent/5" : "border-border"
                }`}
              >
                <p className="text-[11px] text-muted font-medium uppercase tracking-wider mb-3">Voice Tester</p>

                {testerText ? (
                  <div className="space-y-4">
                    <p className="text-sm text-foreground/80 leading-relaxed">
                      {testerText}
                    </p>

                    {/* Emotion tags */}
                    <div className="space-y-2">
                      <p className="text-[10px] text-muted/70 uppercase tracking-wider">Emotion</p>
                      <div className="flex flex-wrap gap-1.5">
                        {EMOTION_TAGS.map(({ label, tag }) => (
                          <button
                            key={tag}
                            onClick={() => toggleTesterTag(tag)}
                            className={`px-2 py-1 rounded-md text-[11px] font-medium transition-all ${
                              testerTags.includes(tag)
                                ? "bg-accent text-black"
                                : "bg-background text-muted border border-border/50 hover:text-foreground"
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Delivery tags */}
                    <div className="space-y-2">
                      <p className="text-[10px] text-muted/70 uppercase tracking-wider">Delivery</p>
                      <div className="flex flex-wrap gap-1.5">
                        {DELIVERY_TAGS.map(({ label, tag }) => (
                          <button
                            key={tag}
                            onClick={() => toggleTesterTag(tag)}
                            className={`px-2 py-1 rounded-md text-[11px] font-medium transition-all ${
                              testerTags.includes(tag)
                                ? "bg-accent text-black"
                                : "bg-background text-muted border border-border/50 hover:text-foreground"
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Reaction tags */}
                    <div className="space-y-2">
                      <p className="text-[10px] text-muted/70 uppercase tracking-wider">Reactions</p>
                      <div className="flex flex-wrap gap-1.5">
                        {REACTION_TAGS.map(({ label, tag }) => (
                          <button
                            key={tag}
                            onClick={() => toggleTesterTag(tag)}
                            className={`px-2 py-1 rounded-md text-[11px] font-medium transition-all ${
                              testerTags.includes(tag)
                                ? "bg-accent text-black"
                                : "bg-background text-muted border border-border/50 hover:text-foreground"
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Active tags preview */}
                    {testerTags.length > 0 && (
                      <p className="text-[10px] font-mono text-accent">
                        {testerTags.map((t) => `[${t}]`).join("")}
                      </p>
                    )}

                    {/* Preview button */}
                    <button
                      onClick={previewTesterAudio}
                      disabled={testerLoading}
                      className="w-full bg-accent hover:bg-accent-hover disabled:opacity-40 text-black font-medium py-2 rounded-lg text-xs transition-colors"
                    >
                      {testerLoading ? (
                        <span className="flex items-center justify-center gap-2">
                          <Spinner /> Previewing...
                        </span>
                      ) : (
                        "Preview Audio"
                      )}
                    </button>

                    {/* Tester audio player */}
                    {testerAudioUrl && (
                      <audio ref={testerAudioRef} src={testerAudioUrl} controls className="w-full" />
                    )}

                    {/* Clear */}
                    <button
                      onClick={() => { setTesterText(""); setTesterTags([]); setTesterAudioUrl(null); }}
                      className="text-[11px] text-muted hover:text-foreground transition-colors"
                    >
                      Clear
                    </button>
                  </div>
                ) : (
                  <div className="py-8 text-center">
                    <p className="text-xs text-muted/60">
                      Drag a paragraph here to<br />test different emotions
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Edit mode */}
        {editMode && (
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-6 items-start">
            {/* Script with inline tags */}
            <div className="bg-card border border-border rounded-xl p-6 space-y-3">
              {blocks.map((block) => (
                <div key={block.id}>
                  {editingBlock === block.id ? (
                    <textarea
                      autoFocus
                      value={block.text}
                      onChange={(e) => updateBlockText(block.id, e.target.value)}
                      onBlur={() => setEditingBlock(null)}
                      onKeyDown={(e) => { if (e.key === "Escape") setEditingBlock(null); }}
                      rows={3}
                      className="w-full bg-background border border-accent rounded-lg px-4 py-3 text-sm leading-relaxed resize-y"
                    />
                  ) : (
                    <div
                      onClick={() => setSelectedBlock(block.id)}
                      onDoubleClick={() => setEditingBlock(block.id)}
                      className={`px-4 py-3 rounded-lg cursor-pointer transition-all border ${
                        selectedBlock === block.id
                          ? "border-accent/40 bg-accent/5"
                          : "border-transparent hover:border-border"
                      }`}
                    >
                      {block.tags.length > 0 && (
                        <div className="flex flex-wrap gap-1 mb-1.5">
                          {block.tags.map((t) => (
                            <span key={t} className="text-[10px] font-mono text-accent bg-accent/10 px-1.5 py-0.5 rounded">
                              {t}
                            </span>
                          ))}
                        </div>
                      )}
                      <p className="text-sm leading-relaxed text-foreground/90">{block.text}</p>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Sidebar */}
            <div className="space-y-4 lg:sticky lg:top-8">
              {/* Tone */}
              <div className="bg-card border border-border rounded-xl p-5 space-y-3">
                <p className="text-[11px] text-muted font-medium uppercase tracking-wider">Tone</p>
                {selectedBlockData ? (
                  <>
                    <p className="text-[11px] text-foreground/50 line-clamp-2">
                      {selectedBlockData.text.slice(0, 80)}
                      {selectedBlockData.text.length > 80 ? "..." : ""}
                    </p>
                    <div className="space-y-2">
                      <p className="text-[10px] text-muted/70 uppercase tracking-wider">Emotion</p>
                      <div className="grid grid-cols-2 gap-1.5">
                        {EMOTION_TAGS.map(({ label, tag }) => (
                          <button
                            key={tag}
                            onClick={() => toggleTag(selectedBlockData.id, tag)}
                            className={`px-2.5 py-1.5 rounded-md text-[11px] font-medium transition-all ${
                              selectedBlockData.tags.includes(tag)
                                ? "bg-accent text-black"
                                : "bg-background text-muted border border-border/50 hover:text-foreground"
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                      <p className="text-[10px] text-muted/70 uppercase tracking-wider pt-1">Delivery</p>
                      <div className="grid grid-cols-2 gap-1.5">
                        {DELIVERY_TAGS.map(({ label, tag }) => (
                          <button
                            key={tag}
                            onClick={() => toggleTag(selectedBlockData.id, tag)}
                            className={`px-2.5 py-1.5 rounded-md text-[11px] font-medium transition-all ${
                              selectedBlockData.tags.includes(tag)
                                ? "bg-accent text-black"
                                : "bg-background text-muted border border-border/50 hover:text-foreground"
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                      <p className="text-[10px] text-muted/70 uppercase tracking-wider pt-1">Reactions</p>
                      <div className="grid grid-cols-2 gap-1.5">
                        {REACTION_TAGS.map(({ label, tag }) => (
                          <button
                            key={tag}
                            onClick={() => toggleTag(selectedBlockData.id, tag)}
                            className={`px-2.5 py-1.5 rounded-md text-[11px] font-medium transition-all ${
                              selectedBlockData.tags.includes(tag)
                                ? "bg-accent text-black"
                                : "bg-background text-muted border border-border/50 hover:text-foreground"
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                ) : (
                  <p className="text-[11px] text-muted/60 py-4 text-center">
                    Click a paragraph to adjust tone
                  </p>
                )}
              </div>

              {/* Voice */}
              <div className="bg-card border border-border rounded-xl p-5 space-y-4">
                <p className="text-[11px] text-muted font-medium uppercase tracking-wider">Voice</p>
                <div className="space-y-3">
                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="text-[11px] text-muted">Stability</span>
                      <span className="text-[11px] text-muted">{stability.toFixed(2)}</span>
                    </div>
                    <input type="range" min="0" max="1" step="0.05" value={stability}
                      onChange={(e) => setStability(parseFloat(e.target.value))}
                      className="w-full accent-accent" />
                    <div className="flex justify-between text-[9px] text-muted/40 mt-0.5">
                      <span>Expressive</span><span>Stable</span>
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="text-[11px] text-muted">Similarity</span>
                      <span className="text-[11px] text-muted">{similarity.toFixed(2)}</span>
                    </div>
                    <input type="range" min="0" max="1" step="0.05" value={similarity}
                      onChange={(e) => setSimilarity(parseFloat(e.target.value))}
                      className="w-full accent-accent" />
                    <div className="flex justify-between text-[9px] text-muted/40 mt-0.5">
                      <span>Creative</span><span>Faithful</span>
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="text-[11px] text-muted">Style</span>
                      <span className="text-[11px] text-muted">{style.toFixed(2)}</span>
                    </div>
                    <input type="range" min="0" max="1" step="0.05" value={style}
                      onChange={(e) => setStyle(parseFloat(e.target.value))}
                      className="w-full accent-accent" />
                    <div className="flex justify-between text-[9px] text-muted/40 mt-0.5">
                      <span>Neutral</span><span>Exaggerated</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Generate button */}
            <div className="lg:col-span-2">
              <button
                onClick={generateAudio}
                disabled={loadingAudio}
                className="w-full bg-accent hover:bg-accent-hover disabled:opacity-40 disabled:cursor-not-allowed text-black font-medium py-3 rounded-lg text-sm transition-colors"
              >
                {loadingAudio ? (
                  <span className="flex items-center justify-center gap-2">
                    <Spinner /> Generating Audio...
                  </span>
                ) : (
                  "Generate Audio"
                )}
              </button>

              {audioUrl && (
                <div className="flex items-center gap-3 bg-card border border-border rounded-lg p-4 mt-4">
                  <audio ref={audioRef} src={audioUrl} controls className="flex-1" />
                  <button
                    onClick={downloadAudio}
                    className="shrink-0 border border-accent text-accent hover:bg-accent hover:text-black font-medium px-4 py-2 rounded-lg text-xs transition-colors"
                  >
                    Download
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {error && (
          <div className="bg-red-950/50 border border-red-900 text-red-300 text-sm px-4 py-3 rounded-lg">
            {error}
          </div>
        )}
      </div>
    </main>
  );
}

function Spinner() {
  return (
    <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
    </svg>
  );
}
