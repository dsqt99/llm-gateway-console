import React, { useEffect, useState } from "react";
import { Copy, Send } from "lucide-react";
import { apiFetch } from "../api/client";
import { useI18n } from "../i18n";
import { AuthUser } from "../types";

interface ConnectInfo {
  litellm_base_url: string;
  litellm_healthy: boolean;
  models: string[];
  key_aliases: string[];
}

export const ConnectPage: React.FC<{ user: AuthUser }> = ({ user }) => {
  const { t } = useI18n();
  const [info, setInfo] = useState<ConnectInfo | null>(null);
  const [model, setModel] = useState("");
  const [alias, setAlias] = useState("console-probe");
  const [prompt, setPrompt] = useState("Reply with OK in one word.");
  const [probeOut, setProbeOut] = useState<string | null>(null);
  const [probing, setProbing] = useState(false);

  useEffect(() => {
    apiFetch<ConnectInfo>("/api/connect/info")
      .then((res) => {
        setInfo(res);
        if (res.models.length && !res.models.includes(model)) {
          setModel(res.models[0]);
        }
      })
      .catch(() => {});
  }, []);

  const baseUrl = info?.litellm_base_url || "http://127.0.0.1:4000/v1";
  const displayModel = model || "your-model-name";

  const curlSnippet = `curl ${baseUrl}/chat/completions \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer YOUR_LITELLM_OR_VIRTUAL_KEY" \\
  -H "X-API-Key-Name: ${alias}" \\
  -d '{
    "model": "${displayModel}",
    "messages": [{"role": "user", "content": "Hello!"}]
  }'`;

  const pythonSnippet = `from openai import OpenAI

client = OpenAI(
    base_url="${baseUrl}",
    api_key="YOUR_LITELLM_OR_VIRTUAL_KEY",
    default_headers={"X-API-Key-Name": "${alias}"},
)

resp = client.chat.completions.create(
    model="${displayModel}",
    messages=[{"role": "user", "content": "Hello!"}],
)
print(resp.choices[0].message.content)`;

  const handleProbe = async (e: React.FormEvent) => {
    e.preventDefault();
    setProbing(true);
    setProbeOut(null);
    try {
      const res = await apiFetch<{ ok: boolean; status_code: number; latency_ms: number; preview: string }>(
        "/api/connect/probe",
        { method: "POST", body: JSON.stringify({ model, prompt, api_key_alias: alias }) }
      );
      setProbeOut(JSON.stringify(res, null, 2));
    } catch (err) {
      setProbeOut(err instanceof Error ? err.message : "Probe error");
    } finally {
      setProbing(false);
    }
  };

  return (
    <div className="space-y-4 cascade-in">
      <div>
        <h1 className="text-[clamp(1.1875rem,1.5vw,1.375rem)] font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
          {t("connectTitle")}
        </h1>
        <p className="text-[13px] text-zinc-500 dark:text-zinc-400">{t("connectSubtitle")}</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-[#151821] rounded-2xl border border-zinc-200 dark:border-[#252A38] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">cURL</h3>
            <button
              type="button"
              onClick={() => navigator.clipboard.writeText(curlSnippet)}
              className="inline-flex items-center gap-1 text-xs text-brand dark:text-[#8C98F8] hover:underline"
            >
              <Copy className="w-3.5 h-3.5" /> {t("copy")}
            </button>
          </div>
          <pre className="p-3 rounded-xl bg-rail text-zinc-200 text-xs font-mono overflow-x-auto">{curlSnippet}</pre>
        </div>

        <div className="bg-white dark:bg-[#151821] rounded-2xl border border-zinc-200 dark:border-[#252A38] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Python OpenAI SDK</h3>
            <button
              type="button"
              onClick={() => navigator.clipboard.writeText(pythonSnippet)}
              className="inline-flex items-center gap-1 text-xs text-brand dark:text-[#8C98F8] hover:underline"
            >
              <Copy className="w-3.5 h-3.5" /> {t("copy")}
            </button>
          </div>
          <pre className="p-3 rounded-xl bg-rail text-zinc-200 text-xs font-mono overflow-x-auto">{pythonSnippet}</pre>
        </div>
      </div>

      {(user.role === "admin" || user.role === "operator") && (
        <div className="bg-white dark:bg-[#151821] rounded-2xl border border-zinc-200 dark:border-[#252A38] p-4 space-y-3">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{t("liveProbeTitle")}</h3>
          <form onSubmit={handleProbe} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs items-end">
            <div>
              <label className="block font-medium text-zinc-600 dark:text-zinc-400 mb-1">{t("model")}</label>
              <select value={model} onChange={(e) => setModel(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-[#2A3042] bg-white dark:bg-[#1C202B] font-mono">
                {(info?.models || [model]).map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-zinc-600 dark:text-zinc-400 mb-1">{t("apiKeyAlias")}</label>
              <input value={alias} onChange={(e) => setAlias(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-[#2A3042] bg-white dark:bg-[#1C202B]" />
            </div>
            <div>
              <label className="block font-medium text-zinc-600 dark:text-zinc-400 mb-1">{t("prompt")}</label>
              <input value={prompt} onChange={(e) => setPrompt(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-[#2A3042] bg-white dark:bg-[#1C202B]" />
            </div>
            <button
              type="submit"
              disabled={probing}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 rounded-lg bg-brand hover:bg-brand-hover text-white font-medium disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              {probing ? t("sending") : t("sendTestProbe")}
            </button>
          </form>
          {probeOut && (
            <pre className="p-3 rounded-xl bg-[#F1F3F6] dark:bg-[#1C202B] border border-zinc-200 dark:border-[#2A3042] text-xs font-mono text-zinc-800 dark:text-zinc-200 overflow-x-auto">
              {probeOut}
            </pre>
          )}
        </div>
      )}
    </div>
  );
};
