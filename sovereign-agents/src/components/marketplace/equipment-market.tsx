"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Boxes, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Panel, EmptyState } from "@/components/ui/panel";
import { Field, Input, Select } from "@/components/ui/input";
import { EthPrice } from "@/components/ui/address";
import { useToast } from "@/components/ui/toast";
import { useWallet } from "@/stores/wallet";
import { ConnectButton } from "@/components/wallet/connect-modal";
import type { EquipmentItem, EquipmentListing } from "@/lib/types";

export function EquipmentMarket() {
  const { toast } = useToast();
  const address = useWallet((s) => s.address);
  const [listings, setListings] = useState<EquipmentListing[]>([]);
  const [items, setItems] = useState<Record<string, EquipmentItem>>({});
  const [owned, setOwned] = useState<{ itemId: string; quantity: number }[]>([]);
  const [allItems, setAllItems] = useState<EquipmentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [itemId, setItemId] = useState("");
  const [price, setPrice] = useState("0.10");
  const [quantity, setQuantity] = useState("1");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [marketRes, equipRes] = await Promise.all([
        fetch("/api/marketplace/equipment?status=active", { cache: "no-store" }),
        fetch(`/api/equipment${address ? `?owner=${encodeURIComponent(address)}` : ""}`, { cache: "no-store" }),
      ]);
      const market = (await marketRes.json()) as { listings?: EquipmentListing[]; items?: Record<string, EquipmentItem> };
      const equip = (await equipRes.json()) as { items?: EquipmentItem[]; owned?: { itemId: string; quantity: number }[] };
      setListings(market.listings ?? []);
      setItems(market.items ?? {});
      setAllItems(equip.items ?? []);
      setOwned(equip.owned ?? []);
    } catch {
      setListings([]);
    } finally {
      setLoading(false);
    }
  }, [address]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(timer);
  }, [load]);

  const ownedView = useMemo(
    () =>
      owned
        .map((o) => ({ ...o, item: allItems.find((i) => i.id === o.itemId) }))
        .filter((o): o is { itemId: string; quantity: number; item: EquipmentItem } => !!o.item && o.quantity > 0),
    [owned, allItems]
  );

  const listEquipment = async () => {
    setError(null);
    if (!itemId) return setError("Select an equipment edition from your vault");
    const priceEth = Number(price);
    const qty = Math.floor(Number(quantity));
    if (!Number.isFinite(priceEth) || priceEth <= 0) return setError("Enter a valid price in ETH");
    if (!Number.isFinite(qty) || qty < 1) return setError("Quantity must be at least 1");
    setBusy("create");
    try {
      const res = await fetch("/api/marketplace/equipment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemId, priceEth, quantity: qty }),
      });
      const j = (await res.json().catch(() => ({}))) as { detail?: string; title?: string; error?: string };
      if (!res.ok) throw new Error(j.detail ?? j.title ?? j.error ?? `Request failed (${res.status})`);
      toast({ kind: "success", title: "Equipment listed", body: `${qty} unit(s) listed for ${priceEth} ETH each.` });
      setItemId("");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Listing failed");
    } finally {
      setBusy(null);
    }
  };

  const act = async (listing: EquipmentListing, action: "buy" | "cancel") => {
    setBusy(listing.id);
    try {
      const res = await fetch(`/api/marketplace/equipment/${listing.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const j = (await res.json().catch(() => ({}))) as { detail?: string; title?: string; error?: string };
      if (!res.ok) throw new Error(j.detail ?? j.title ?? j.error ?? `Request failed (${res.status})`);
      toast({
        kind: action === "buy" ? "success" : "info",
        title: action === "buy" ? "Equipment acquired" : "Equipment listing cancelled",
        body: action === "buy" ? `${listing.quantity} unit(s) added to your vault.` : "Quantity returned to your vault.",
      });
      await load();
    } catch (e) {
      toast({ kind: "error", title: "Equipment trade failed", body: e instanceof Error ? e.message : "Request failed" });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="space-y-4">
        {loading ? (
          <Panel className="h-48 animate-pulse" />
        ) : listings.length === 0 ? (
          <EmptyState
            icon={<Boxes className="size-7" />}
            title="No equipment listed"
            description="Mint an equipment edition in the Studio (it lands in your vault), then list units here. Trades settle on the platform equipment ledger and update per-wallet ERC-1155 balances."
          />
        ) : (
          listings.map((listing) => {
            const item = items[listing.itemId];
            const isSeller = !!address && address.toLowerCase() === listing.seller.toLowerCase();
            return (
              <Panel key={listing.id} className="p-5" data-testid="equipment-listing">
                <div className="flex flex-wrap items-center gap-4">
                  <span
                    className="flex size-11 shrink-0 items-center justify-center rounded-xl border"
                    style={{ borderColor: `${item?.color ?? "#8f7bff"}55`, background: `${item?.color ?? "#8f7bff"}14`, color: item?.color ?? "#8f7bff" }}
                  >
                    <Boxes className="size-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-ink">{item?.name ?? listing.itemId}</span>
                      <Badge tone="violet">{item?.slot ?? "edition"}</Badge>
                      <Badge tone="outline">×{listing.quantity}</Badge>
                    </div>
                    <p className="mt-0.5 text-xs text-faint">{item?.note ?? "ERC-1155 equipment edition"}</p>
                  </div>
                  <div className="text-right">
                    <EthPrice eth={listing.priceEth} size="md" />
                    <div className="micro !text-[8px] text-faint">per unit</div>
                  </div>
                  {isSeller ? (
                    <Button variant="danger" size="sm" disabled={busy === listing.id} onClick={() => act(listing, "cancel")}>
                      Cancel
                    </Button>
                  ) : address ? (
                    <Button variant="primary" size="sm" disabled={busy === listing.id} onClick={() => act(listing, "buy")}>
                      {busy === listing.id ? "Settling…" : `Buy · ${(listing.priceEth * listing.quantity).toFixed(3)} ETH`}
                    </Button>
                  ) : (
                    <ConnectButton />
                  )}
                </div>
              </Panel>
            );
          })
        )}
      </div>

      <aside>
        <Panel className="p-5">
          <div className="flex items-center gap-2">
            <Plus className="size-4 text-accent" />
            <h2 className="font-display text-lg font-semibold text-ink">List equipment</h2>
          </div>
          {!address ? (
            <div className="mt-4 space-y-3 text-sm text-muted">
              <p>Connect a wallet to list equipment from your vault.</p>
              <ConnectButton />
            </div>
          ) : ownedView.length === 0 ? (
            <p className="mt-4 text-sm text-faint">
              Your vault is empty. Mint an equipment edition from the Studio equipment workshop to receive supply.
            </p>
          ) : (
            <div className="mt-4 space-y-4">
              <Field label="Vault item" required>
                <Select value={itemId} onChange={(e) => setItemId(e.target.value)}>
                  <option value="">Select equipment…</option>
                  {ownedView.map((o) => (
                    <option key={o.itemId} value={o.itemId}>
                      {o.item.name} · {o.quantity} owned
                    </option>
                  ))}
                </Select>
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Price / unit (ETH)" required>
                  <Input type="number" inputMode="decimal" min="0.0001" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} />
                </Field>
                <Field label="Quantity" required>
                  <Input type="number" inputMode="numeric" min="1" step="1" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
                </Field>
              </div>
              {error && <p className="text-xs text-danger">{error}</p>}
              <Button variant="primary" full disabled={busy === "create"} onClick={listEquipment}>
                {busy === "create" ? "Listing…" : "List on equipment market"}
              </Button>
              <p className="text-[10px] leading-relaxed text-faint">
                Listing escrows the selected quantity from your vault ledger. Cancelling returns it; buying credits the buyer.
              </p>
            </div>
          )}
        </Panel>
      </aside>
    </div>
  );
}
