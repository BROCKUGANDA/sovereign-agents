"use client";

import { Badge, MicroLabel } from "@/components/ui/badge";
import { Field, Select, Slider, Toggle } from "@/components/ui/input";
import { Panel, Skeleton } from "@/components/ui/panel";
import { useDraft, slugify } from "@/stores/draft";
import { WizardFooter, useMounted } from "@/components/forge/wizard-shell";
import { CATEGORIES } from "@/lib/catalog";
import type { Collection } from "@/lib/types";
import { hashSeed } from "@/lib/utils";
import { cn } from "@/lib/utils";

const LICENSES = [
  { id: "personal", label: "Personal Use", blurb: "Private, non-commercial deployment of the agent." },
  { id: "commercial", label: "Commercial Use", blurb: "Revenue-generating operation of the agent by licensees." },
  { id: "derivative", label: "Derivative Works", blurb: "Licensees may build modifications and extensions on top." },
  { id: "exclusive", label: "Exclusive License", blurb: "Sole rights for the granted scope and duration." },
] as const;

function pseudoCid(seed: string): string {
  let h = hashSeed(seed || "forge") || 1;
  const alphabet = "abcdefghijklmnopqrstuvwxyz234567";
  let out = "bafybei";
  for (let i = 0; i < 44; i++) {
    h = Math.imul(h ^ (h >>> 15), 2246822519) + i * 7;
    out += alphabet[Math.abs(h) % 32];
  }
  return out;
}

export function MetadataStep({ collections }: { collections: Collection[] }) {
  const mounted = useMounted();
  const draft = useDraft((s) => s.draft);
  const update = useDraft((s) => s.update);
  const updateLicense = useDraft((s) => s.updateLicense);

  if (!mounted) {
    return (
      <div className="grid gap-8 lg:grid-cols-[1fr_420px]">
        <div className="space-y-8">
          <Skeleton className="h-56" />
          <Skeleton className="h-64" />
          <Skeleton className="h-32" />
        </div>
        <Skeleton className="h-[560px]" />
      </div>
    );
  }

  const exampleEth = (4 * draft.royaltyBps) / 10000;
  const categoryLabel = CATEGORIES.find((c) => c.id === draft.category)?.label ?? draft.category;
  const cid = pseudoCid(draft.identifier || slugify(draft.name) || "forge");

  const metadata = {
    name: draft.name.trim() || "Unnamed Vessel",
    description: draft.description.trim() || "(description pending — 40 char minimum for mint)",
    image: `ipfs://${cid}`,
    attributes: [
      { trait_type: "Category", value: categoryLabel },
      { trait_type: "Rarity", value: draft.rarity },
      { trait_type: "Form", value: draft.form.type },
      { trait_type: "Availability", value: draft.availability },
      ...draft.traits.map((t) => ({ trait_type: t.label, value: t.value })),
      ...Object.entries(draft.stats).map(([k, v]) => ({ trait_type: k[0].toUpperCase() + k.slice(1), value: v })),
      { trait_type: "Languages", value: draft.languages.join(", ") || "—" },
      ...(draft.capabilities.length
        ? [{ trait_type: "Capabilities", value: draft.capabilities.join(", ") }]
        : []),
    ],
    royalty: { bps: draft.royaltyBps, standard: "ERC-2981" },
    license: Object.entries(draft.licenseTerms)
      .filter(([, v]) => v)
      .map(([k]) => k),
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_420px]">
      <div className="space-y-8">
        {/* ── royalty ── */}
        <Panel className="p-6 md:p-8">
          <div className="flex items-center justify-between">
            <MicroLabel className="text-accent">creator royalty</MicroLabel>
            <Badge tone="outline">ERC-2981</Badge>
          </div>
          <div className="mt-6">
            <Slider
              label="Royalty on secondary sales"
              value={draft.royaltyBps}
              min={0}
              max={1000}
              step={50}
              format={(v) => `${(v / 100).toFixed(1)}%`}
              onChange={(v) => update({ royaltyBps: v })}
            />
            <div className="mt-2 flex justify-between font-mono text-[10px] text-faint">
              <span>0 bps</span>
              <span>1000 bps</span>
            </div>
          </div>
          <div className="mt-6 flex items-center justify-between rounded-xl border border-line bg-obsidian/50 px-5 py-4">
            <div>
              <div className="micro">on a 4.000 eth sale you receive</div>
              <div className="mt-1.5 font-display text-2xl font-semibold tracking-tight text-accent">
                {exampleEth.toFixed(3)} ETH
              </div>
            </div>
            <div className="text-right font-mono text-[10px] leading-relaxed text-faint">
              <div>{draft.royaltyBps} bps</div>
              <div>paid to creator wallet</div>
              <div>enforced by exchange</div>
            </div>
          </div>
        </Panel>

        {/* ── license terms ── */}
        <Panel className="p-6 md:p-8">
          <MicroLabel className="text-accent">license terms</MicroLabel>
          <p className="mt-2 text-[13px] leading-relaxed text-muted">
            Defaults baked into the token metadata. Specific licenses are issued per-licensee from the agent
            page after mint.
          </p>
          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            {LICENSES.map((l) => (
              <Toggle
                key={l.id}
                checked={draft.licenseTerms[l.id]}
                onChange={(v) => updateLicense({ [l.id]: v })}
                label={l.label}
                description={l.blurb}
              />
            ))}
          </div>
          {draft.licenseTerms.exclusive && (
            <p className="mt-4 rounded-lg border border-gold/30 bg-gold/10 px-4 py-3 text-xs leading-relaxed text-gold">
              Exclusive flag set — future non-exclusive licenses will require an explicit override when issued.
            </p>
          )}
        </Panel>

        {/* ── collection ── */}
        <Panel className="p-6 md:p-8">
          <MicroLabel className="text-accent">collection assignment</MicroLabel>
          <div className="mt-5">
            <Field label="Mint into" hint="optional">
              <Select value={draft.collectionId} onChange={(e) => update({ collectionId: e.target.value })}>
                <option value="">No collection (standalone)</option>
                {collections.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.verified ? " · verified" : ""}
                  </option>
                ))}
              </Select>
            </Field>
            <p className="mt-3 text-xs leading-relaxed text-faint">
              Standalone agents are discoverable through the open marketplace index; collections add shared
              floors, banners and royalty routing. You can move the agent into a collection later.
            </p>
          </div>
        </Panel>
      </div>

      {/* ── pinned metadata preview ── */}
      <div className="lg:sticky lg:top-28 lg:self-start">
        <Panel glow className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-line bg-obsidian/50 px-5 py-3">
            <MicroLabel className="text-accent">erc-721 metadata · will be pinned</MicroLabel>
            <Badge tone="violet">ipfs</Badge>
          </div>
          <div className="max-h-[560px] overflow-y-auto bg-void/70 p-5">
            <JsonView data={metadata} />
          </div>
          <div className="border-t border-line bg-obsidian/50 px-5 py-3.5">
            <div className="flex items-center justify-between font-mono text-[10px] text-faint">
              <span>cid (deterministic preview)</span>
              <span className="truncate pl-4 text-cyanx">{cid.slice(0, 20)}…</span>
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-faint">
              The image field resolves to your vessel thumbnail; attributes are immutable once minted —
              later changes issue a new token URI version instead.
            </p>
          </div>
        </Panel>
      </div>

      <WizardFooter />
    </div>
  );
}

/* minimal JSON renderer with constellation palette syntax coloring */
export function JsonView({ data }: { data: unknown }) {
  const lines = JSON.stringify(data, null, 2).split("\n");
  return (
    <pre className="font-mono text-[11px] leading-[1.75]">
      {lines.map((line, i) => {
        const m = line.match(/^(\s*)"([^"]*)":\s?(.*)$/);
        if (!m) {
          return (
            <div key={i} className="text-faint">
              {line}
            </div>
          );
        }
        const [, indent, key, rest] = m;
        return (
          <div key={i}>
            {indent}
            <span className="text-cyanx">&quot;{key}&quot;</span>
            <span className="text-faint">: </span>
            <ValueSpan raw={rest} />
          </div>
        );
      })}
    </pre>
  );
}

function ValueSpan({ raw }: { raw: string }) {
  const trailing = raw.endsWith(",") ? "," : "";
  const body = trailing ? raw.slice(0, -1) : raw;
  let cls = "text-faint";
  if (/^".*"$/.test(body)) cls = "text-accent";
  else if (/^-?\d+(\.\d+)?$/.test(body)) cls = "text-violet";
  else if (body === "true" || body === "false") cls = "text-magenta";
  else if (body === "null") cls = "text-danger";
  return (
    <>
      <span className={cn(cls, trailing === "," && "mr-0")}>{body}</span>
      {trailing && <span className="text-faint">{trailing}</span>}
    </>
  );
}
