import React, { useEffect, useState } from "react";
import { Check, Copy, Send } from "lucide-react";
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
  const [copiedSnippet, setCopiedSnippet] = useState<"curl" | "python" | null>(null);
  const [protocol, setProtocol] = useState<"openai" | "anthropic">("openai");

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
  const anthropicBaseUrl = baseUrl.replace(/\/v1\/?$/, "");
  const displayModel = model || "your-model-name";

  const curlSnippet =
    protocol === "openai"
      ? `curl ${baseUrl}/chat/completions \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer YOUR_LITELLM_OR_VIRTUAL_KEY" \\
  -H "X-API-Key-Name: ${alias}" \\
  -d '{
    "model": "${displayModel}",
    "messages": [{"role": "user", "content": "Hello!"}]
  }'`
      : `curl ${anthropicBaseUrl}/v1/messages \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: YOUR_LITELLM_OR_VIRTUAL_KEY" \\
  -H "anthropic-version: 2023-06-01" \\
  -H "X-API-Key-Name: ${alias}" \\
  -d '{
    "model": "${displayModel}",
    "max_tokens": 1024,
    "messages": [{"role": "user", "content": "Hello!"}]
  }'`;

  const pythonSnippet =
    protocol === "openai"
      ? `from openai import OpenAI

client = OpenAI(
    base_url="${baseUrl}",
    api_key="YOUR_LITELLM_OR_VIRTUAL_KEY",
    default_headers={"X-API-Key-Name": "${alias}"},
)

resp = client.chat.completions.create(
    model="${displayModel}",
    messages=[{"role": "user", "content": "Hello!"}],
)
print(resp.choices[0].message.content)`
      : `from anthropic import Anthropic

client = Anthropic(
    base_url="${anthropicBaseUrl}",
    api_key="YOUR_LITELLM_OR_VIRTUAL_KEY",
    default_headers={"X-API-Key-Name": "${alias}"},
)

resp = client.messages.create(
    model="${displayModel}",
    max_tokens=1024,
    messages=[{"role": "user", "content": "Hello!"}],
)
print(resp.content[0].text)`;

  const copySnippet = (kind: "curl" | "python", text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedSnippet(kind);
    setTimeout(() => setCopiedSnippet((cur) => (cur === kind ? null : cur)), 1500);
  };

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
    <div className="space-y-5 cascade-in">
      <div>
        <h1 className="text-[clamp(1.375rem,2vw,1.625rem)] font-semibold text-[#111111] dark:text-[#F5F5F4] tracking-[-0.03em] leading-[1.15]">
          {t("connectTitle")}
        </h1>
        <p className="text-[13px] text-[#575753] dark:text-[#A1A1AA] mt-1 max-w-[65ch]">
          {t("connectSubtitle")}
        </p>
      </div>

      <div className="inline-flex rounded-lg bg-[#F5F5F3] dark:bg-[#161619] p-0.5 border border-[#EAEAE6] dark:border-white/[0.06] text-[12px]">
        <button
          type="button"
          onClick={() => setProtocol("openai")}
          className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
            protocol === "openai"
              ? "bg-white dark:bg-[#222226] text-[#111111] dark:text-[#F5F5F4] shadow-sm"
              : "text-[#787774] dark:text-[#8E8E95] hover:text-[#111111] dark:hover:text-white"
          }`}
        >
          OpenAI-Compatible
        </button>
        <button
          type="button"
          onClick={() => setProtocol("anthropic")}
          className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
            protocol === "anthropic"
              ? "bg-white dark:bg-[#222226] text-[#111111] dark:text-[#F5F5F4] shadow-sm"
              : "text-[#787774] dark:text-[#8E8E95] hover:text-[#111111] dark:hover:text-white"
          }`}
        >
          Anthropic-Compatible
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="surface-card overflow-hidden">
          <div className="px-4 py-3 border-b border-[#EAEAE6] dark:border-white/[0.06] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-[#D4D4CE] dark:bg-white/[0.14]" />
                <span className="w-2 h-2 rounded-full bg-[#D4D4CE] dark:bg-white/[0.14]" />
                <span className="w-2 h-2 rounded-full bg-[#D4D4CE] dark:bg-white/[0.14]" />
              </div>
              <h2 className="text-[13px] font-semibold text-[#111111] dark:text-[#F5F5F4]">cURL</h2>
            </div>
            <button
              type="button"
              onClick={() => copySnippet("curl", curlSnippet)}
              className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#575753] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-white transition-colors"
            >
              {copiedSnippet === "curl" ? (
                <Check className="w-3.5 h-3.5 text-[#10B981]" strokeWidth={1.6} />
              ) : (
                <Copy className="w-3.5 h-3.5" strokeWidth={1.6} />
              )}
              {copiedSnippet === "curl" ? t("copied") : t("copy")}
            </button>
          </div>
          <pre className="p-4 bg-[#0D0D0F] text-[#E4E4E7] text-[12px] leading-relaxed font-mono overflow-x-auto">
            {curlSnippet}
          </pre>
        </div>

        <div className="surface-card overflow-hidden">
          <div className="px-4 py-3 border-b border-[#EAEAE6] dark:border-white/[0.06] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-[#D4D4CE] dark:bg-white/[0.14]" />
                <span className="w-2 h-2 rounded-full bg-[#D4D4CE] dark:bg-white/[0.14]" />
                <span className="w-2 h-2 rounded-full bg-[#D4D4CE] dark:bg-white/[0.14]" />
              </div>
              <h2 className="text-[13px] font-semibold text-[#111111] dark:text-[#F5F5F4]">
                {protocol === "openai" ? "Python OpenAI SDK" : "Python Anthropic SDK"}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => copySnippet("python", pythonSnippet)}
              className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#575753] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-white transition-colors"
            >
              {copiedSnippet === "python" ? (
                <Check className="w-3.5 h-3.5 text-[#10B981]" strokeWidth={1.6} />
              ) : (
                <Copy className="w-3.5 h-3.5" strokeWidth={1.6} />
              )}
              {copiedSnippet === "python" ? t("copied") : t("copy")}
            </button>
          </div>
          <pre className="p-4 bg-[#0D0D0F] text-[#E4E4E7] text-[12px] leading-relaxed font-mono overflow-x-auto">
            {pythonSnippet}
          </pre>
        </div>
      </div>

      {(user.role === "admin" || user.role === "operator") && (
        <div className="surface-card p-5 space-y-4">
          <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[#111111] dark:text-[#F5F5F4]">
            {t("liveProbeTitle")}
          </h2>
          <form onSubmit={handleProbe} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 text-[12px] items-end">
            <div>
              <label className="block font-medium text-[#575753] dark:text-[#A1A1AA] mb-1">{t("model")}</label>
              <select
                value={model}
                onChange={(e) => setModel(e.target.value)}
                className="input-field font-mono"
              >
                {(info?.models || [model]).map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-[#575753] dark:text-[#A1A1AA] mb-1">
                {t("apiKeyAlias")}
              </label>
              <input value={alias} onChange={(e) => setAlias(e.target.value)} className="input-field" />
            </div>
            <div>
              <label className="block font-medium text-[#575753] dark:text-[#A1A1AA] mb-1">{t("prompt")}</label>
              <input value={prompt} onChange={(e) => setPrompt(e.target.value)} className="input-field" />
            </div>
            <button
              type="submit"
              disabled={probing}
              className="btn-primary px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-[12.5px]"
            >
              <Send className="w-3.5 h-3.5" strokeWidth={1.6} />
              {probing ? t("sending") : t("sendTestProbe")}
            </button>
          </form>
          {probeOut && (
            <pre className="p-3.5 rounded-xl bg-[#F5F5F3] dark:bg-[#161619] border border-[#EAEAE6] dark:border-white/[0.08] text-[12px] font-mono text-[#111111] dark:text-[#F5F5F4] overflow-x-auto">
              {probeOut}
            </pre>
          )}
        </div>
      )}
    </div>
  );
};
