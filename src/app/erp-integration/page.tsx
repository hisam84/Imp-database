"use client";

import { useEffect, useState } from "react";
import { SidebarLayout } from "@/components/SidebarLayout";
import { useUserSession } from "@/lib/userSession";

interface ApiKeyItem {
  id: string;
  name: string;
  keyPrefix: string;
  scopes: string[];
  isActive: boolean;
  lastUsedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
}

interface WebhookItem {
  id: string;
  name: string;
  url: string;
  secretPreview: string;
  events: string[];
  isActive: boolean;
  createdAt: string;
}

interface SyncLogItem {
  id: string;
  direction: string;
  event: string | null;
  endpoint: string;
  method: string;
  statusCode: number;
  summary: string | null;
  createdAt: string;
}

const API_ENDPOINTS = [
  { resource: "All Database (Single Link)", path: "/api/v1/all", methods: "GET" },
  { resource: "Health Check", path: "/api/v1/health", methods: "GET" },
  { resource: "Institutions", path: "/api/v1/institutions", methods: "GET, POST, PATCH, DELETE" },
  { resource: "Custom Fields", path: "/api/v1/custom-fields", methods: "GET, POST, PATCH, DELETE" },
  { resource: "Companies", path: "/api/v1/companies", methods: "GET, POST, PATCH, DELETE" },
  { resource: "Softwares", path: "/api/v1/softwares", methods: "GET, POST, PATCH, DELETE" },
  { resource: "Subscriptions", path: "/api/v1/subscriptions", methods: "GET, POST, PATCH, DELETE" },
  { resource: "Targeted Clients", path: "/api/v1/targeted-clients", methods: "GET, POST, PATCH, DELETE" },
  { resource: "Targeted Categories", path: "/api/v1/targeted-categories", methods: "GET, POST, PATCH, DELETE" },
  { resource: "Employees", path: "/api/v1/employees", methods: "GET, POST, PATCH, DELETE" },
  { resource: "Tasks", path: "/api/v1/tasks", methods: "GET, POST, PATCH, DELETE" },
];

export default function ErpIntegrationPage() {
  const { isSuperAdmin, mounted } = useUserSession();
  const [activeTab, setActiveTab] = useState<"keys" | "webhooks" | "docs" | "logs">("keys");

  const [keys, setKeys] = useState<ApiKeyItem[]>([]);
  const [webhooks, setWebhooks] = useState<WebhookItem[]>([]);
  const [logs, setLogs] = useState<SyncLogItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [newKeyName, setNewKeyName] = useState("");
  const [createdRawKey, setCreatedRawKey] = useState<string | null>(null);

  const [whName, setWhName] = useState("");
  const [whUrl, setWhUrl] = useState("");
  const [whEvents, setWhEvents] = useState("*");
  const [createdWhSecret, setCreatedWhSecret] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const apiBase =
    typeof window !== "undefined" && window.location.pathname.startsWith("/database")
      ? "/database"
      : "";

  const originBase =
    typeof window !== "undefined" ? `${window.location.origin}${apiBase}` : "";

  const loadAll = async () => {
    setLoading(true);
    try {
      const [kRes, wRes, lRes] = await Promise.all([
        fetch(`${apiBase}/api/erp/keys`),
        fetch(`${apiBase}/api/erp/webhooks`),
        fetch(`${apiBase}/api/erp/logs`),
      ]);
      if (kRes.ok) {
        const kd = await kRes.json();
        setKeys(kd.data || []);
      }
      if (wRes.ok) {
        const wd = await wRes.json();
        setWebhooks(wd.data || []);
      }
      if (lRes.ok) {
        const ld = await lRes.json();
        setLogs(ld.data || []);
      }
    } catch (err) {
      console.error("Failed to load ERP integration data:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleCreateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKeyName.trim()) return;
    setStatusMessage(null);
    const res = await fetch(`${apiBase}/api/erp/keys`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newKeyName.trim(), scopes: ["*"] }),
    });
    const data = await res.json();
    if (res.ok && data.data?.rawKey) {
      setCreatedRawKey(data.data.rawKey);
      setNewKeyName("");
      await loadAll();
    } else {
      setStatusMessage(data.error || "Failed to create API key");
    }
  };

  const handleToggleKey = async (item: ApiKeyItem) => {
    await fetch(`${apiBase}/api/erp/keys/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !item.isActive }),
    });
    await loadAll();
  };

  const handleDeleteKey = async (id: string) => {
    await fetch(`${apiBase}/api/erp/keys/${id}`, { method: "DELETE" });
    await loadAll();
  };

  const handleCreateWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!whName.trim() || !whUrl.trim()) return;
    setStatusMessage(null);
    const events = whEvents
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const res = await fetch(`${apiBase}/api/erp/webhooks`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: whName.trim(),
        url: whUrl.trim(),
        events: events.length > 0 ? events : ["*"],
      }),
    });
    const data = await res.json();
    if (res.ok) {
      if (data.data?.secret) {
        setCreatedWhSecret(data.data.secret);
      }
      setWhName("");
      setWhUrl("");
      setWhEvents("*");
      await loadAll();
    } else {
      setStatusMessage(data.error || "Failed to create webhook");
    }
  };

  const handleTestWebhook = async (id: string) => {
    setStatusMessage("Sending test webhook...");
    const res = await fetch(`${apiBase}/api/erp/webhooks/${id}`, { method: "POST" });
    const data = await res.json();
    if (res.ok) {
      setStatusMessage(`Webhook test result: ${data.data?.summary || "Sent"}`);
      await loadAll();
    } else {
      setStatusMessage(data.error || "Failed to test webhook");
    }
  };

  const handleToggleWebhook = async (wh: WebhookItem) => {
    await fetch(`${apiBase}/api/erp/webhooks/${wh.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !wh.isActive }),
    });
    await loadAll();
  };

  const handleDeleteWebhook = async (id: string) => {
    await fetch(`${apiBase}/api/erp/webhooks/${id}`, { method: "DELETE" });
    await loadAll();
  };

  if (mounted && !isSuperAdmin) {
    return (
      <SidebarLayout>
        <div className="p-8 text-center text-red-600 font-medium">
          Access denied. Super Admin privileges required.
        </div>
      </SidebarLayout>
    );
  }

  return (
    <SidebarLayout>
      <div className="max-w-6xl mx-auto p-4 sm:p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
              ERP API &amp; Webhooks
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Two-Way REST API (`/api/v1/*`) এবং রিয়েল-টাইম Outbound Webhook ম্যানেজমেন্ট।
            </p>
          </div>
          <button
            onClick={loadAll}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
          >
            Refresh
          </button>
        </div>

        {statusMessage && (
          <div className="p-3 rounded-lg bg-teal-50 dark:bg-teal-900/30 border border-teal-200 dark:border-teal-700 text-sm text-teal-800 dark:text-teal-200">
            {statusMessage}
          </div>
        )}

        <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-700 pb-2">
          {(
            [
              { id: "keys", label: "API Keys" },
              { id: "webhooks", label: "Outbound Webhooks" },
              { id: "docs", label: "API Reference" },
              { id: "logs", label: "Sync Logs" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition ${
                activeTab === tab.id
                  ? "bg-teal-600 text-white"
                  : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === "keys" && (
          <div className="space-y-6">
            <form
              onSubmit={handleCreateKey}
              className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row gap-3"
            >
              <input
                type="text"
                placeholder="API Key Name (e.g. Main ERP Production)"
                value={newKeyName}
                onChange={(e) => setNewKeyName(e.target.value)}
                className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                required
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium"
              >
                Generate API Key
              </button>
            </form>

            {createdRawKey && (
              <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-900/30 border border-amber-300 dark:border-amber-700 space-y-2">
                <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">
                  নতুন API Key তৈরি হয়েছে! এটি নিরাপত্তার জন্য শুধুমাত্র একবারই দেখানো হচ্ছে—কপি করে সংরক্ষণ করুন:
                </p>
                <div className="flex items-center gap-2">
                  <code className="flex-1 p-2 rounded bg-white dark:bg-slate-950 border text-xs font-mono break-all">
                    {createdRawKey}
                  </code>
                  <button
                    onClick={() => navigator.clipboard.writeText(createdRawKey)}
                    className="px-3 py-2 rounded bg-amber-600 text-white text-xs font-medium"
                  >
                    Copy
                  </button>
                </div>
              </div>
            )}

            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 dark:bg-slate-800 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Name</th>
                    <th className="px-4 py-3">Prefix</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Last Used</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                  {loading ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-slate-400">
                        Loading...
                      </td>
                    </tr>
                  ) : keys.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-slate-400">
                        No API keys generated yet.
                      </td>
                    </tr>
                  ) : (
                    keys.map((k) => (
                      <tr key={k.id}>
                        <td className="px-4 py-3 font-medium">{k.name}</td>
                        <td className="px-4 py-3 font-mono text-xs">{k.keyPrefix}...</td>
                        <td className="px-4 py-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                              k.isActive
                                ? "bg-emerald-100 text-emerald-700"
                                : "bg-slate-200 text-slate-600"
                            }`}
                          >
                            {k.isActive ? "Active" : "Disabled"}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500">
                          {k.lastUsedAt ? new Date(k.lastUsedAt).toLocaleString() : "Never"}
                        </td>
                        <td className="px-4 py-3 text-right space-x-2">
                          <button
                            onClick={() => handleToggleKey(k)}
                            className="text-xs text-teal-600 hover:underline"
                          >
                            {k.isActive ? "Disable" : "Enable"}
                          </button>
                          <button
                            onClick={() => handleDeleteKey(k.id)}
                            className="text-xs text-red-600 hover:underline"
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === "webhooks" && (
          <div className="space-y-6">
            <form
              onSubmit={handleCreateWebhook}
              className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-4 gap-3"
            >
              <input
                type="text"
                placeholder="Webhook Name (e.g. ERP Sync)"
                value={whName}
                onChange={(e) => setWhName(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                required
              />
              <input
                type="url"
                placeholder="https://erp.example.com/webhook"
                value={whUrl}
                onChange={(e) => setWhUrl(e.target.value)}
                className="sm:col-span-2 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                required
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Events (* or institution.updated)"
                  value={whEvents}
                  onChange={(e) => setWhEvents(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium"
                >
                  Add
                </button>
              </div>
            </form>

            {createdWhSecret && (
              <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-900/30 border border-amber-300 dark:border-amber-700 space-y-2">
                <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">
                  Webhook Secret তৈরি হয়েছে (নিরাপত্তার জন্য শুধুমাত্র একবারই দেখানো হচ্ছে):
                </p>
                <div className="flex items-center gap-2">
                  <code className="flex-1 p-2 rounded bg-white dark:bg-slate-950 border text-xs font-mono break-all">
                    {createdWhSecret}
                  </code>
                  <button
                    onClick={() => navigator.clipboard.writeText(createdWhSecret)}
                    className="px-3 py-2 rounded bg-amber-600 text-white text-xs font-medium"
                  >
                    Copy
                  </button>
                </div>
              </div>
            )}

            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 dark:bg-slate-800 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Name</th>
                    <th className="px-4 py-3">URL</th>
                    <th className="px-4 py-3">Secret (HMAC-SHA256)</th>
                    <th className="px-4 py-3">Events</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                  {webhooks.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-slate-400">
                        No webhooks configured yet.
                      </td>
                    </tr>
                  ) : (
                    webhooks.map((wh) => (
                      <tr key={wh.id}>
                        <td className="px-4 py-3 font-medium">{wh.name}</td>
                        <td className="px-4 py-3 text-xs font-mono break-all">{wh.url}</td>
                        <td className="px-4 py-3 text-xs font-mono">{wh.secretPreview}</td>
                        <td className="px-4 py-3 text-xs">
                          {Array.isArray(wh.events) ? wh.events.join(", ") : "*"}
                        </td>
                        <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                          <button
                            onClick={() => handleTestWebhook(wh.id)}
                            className="text-xs text-blue-600 hover:underline"
                          >
                            Test Ping
                          </button>
                          <button
                            onClick={() => handleToggleWebhook(wh)}
                            className="text-xs text-teal-600 hover:underline"
                          >
                            {wh.isActive ? "Disable" : "Enable"}
                          </button>
                          <button
                            onClick={() => handleDeleteWebhook(wh.id)}
                            className="text-xs text-red-600 hover:underline"
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === "docs" && (
          <div className="space-y-4 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
            <h2 className="text-lg font-semibold">Two-Way REST API Reference</h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Base URL: <code className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">{originBase}</code>
              <br />
              Authentication Header: <code className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">x-api-key: &lt;YOUR_API_KEY&gt;</code> অথবা{" "}
              <code className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">Authorization: Bearer &lt;YOUR_API_KEY&gt;</code>
            </p>
            <p className="text-xs text-slate-500">
              Query Parameters (GET List): <code>?page=1&amp;limit=50&amp;updatedSince=2026-01-01T00:00:00Z&amp;includeDeleted=true&amp;search=keyword</code>
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left border-t border-slate-200 dark:border-slate-700">
                <thead className="text-xs uppercase text-slate-500">
                  <tr>
                    <th className="py-2 pr-4">Resource</th>
                    <th className="py-2 pr-4">Endpoint</th>
                    <th className="py-2">Supported Methods</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                  {API_ENDPOINTS.map((ep) => (
                    <tr key={ep.path}>
                      <td className="py-2 pr-4 font-medium">{ep.resource}</td>
                      <td className="py-2 pr-4 font-mono text-xs">{ep.path}</td>
                      <td className="py-2 text-xs">{ep.methods}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === "logs" && (
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Time</th>
                  <th className="px-4 py-3">Direction</th>
                  <th className="px-4 py-3">Method / Event</th>
                  <th className="px-4 py-3">Endpoint</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-center text-slate-400">
                      No sync logs recorded yet.
                    </td>
                  </tr>
                ) : (
                  logs.map((log) => (
                    <tr key={log.id}>
                      <td className="px-4 py-2 text-xs text-slate-500 whitespace-nowrap">
                        {new Date(log.createdAt).toLocaleString()}
                      </td>
                      <td className="px-4 py-2 text-xs font-medium">{log.direction}</td>
                      <td className="px-4 py-2 text-xs font-mono">
                        {log.event ? `${log.method} (${log.event})` : log.method}
                      </td>
                      <td className="px-4 py-2 text-xs font-mono break-all">{log.endpoint}</td>
                      <td className="px-4 py-2 text-xs font-semibold">
                        <span
                          className={
                            log.statusCode >= 200 && log.statusCode < 300
                              ? "text-emerald-600"
                              : "text-red-600"
                          }
                        >
                          {log.statusCode}
                        </span>
                      </td>
                      <td className="px-4 py-2 text-xs text-slate-600 dark:text-slate-300">
                        {log.summary}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </SidebarLayout>
  );
}
