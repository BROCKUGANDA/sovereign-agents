import { describe, expect, test } from "bun:test";
import { checkTokenOwnership, OwnershipQueryError, type OwnershipReadClient } from "../../src/lib/chain/ownership";

const CONTRACT = "0x1111111111111111111111111111111111111111";
const HOLDER = "0x2222222222222222222222222222222222222222";
const OTHER = "0x3333333333333333333333333333333333333333";

function clientWith(result: unknown, calls: { fn?: string; args?: readonly unknown[] } = {}): OwnershipReadClient {
  return {
    async readContract(args) {
      calls.fn = args.functionName;
      calls.args = args.args;
      return result;
    },
  };
}

describe("ownership adapter (ERC-721 + ERC-1155)", () => {
  test("ERC-721 uses ownerOf(uint256) and compares addresses case-insensitively", async () => {
    const calls: { fn?: string; args?: readonly unknown[] } = {};
    const res = await checkTokenOwnership({ standard: "erc721", contract: CONTRACT, tokenId: "7", address: HOLDER.toUpperCase() }, clientWith(HOLDER, calls));
    expect(calls.fn).toBe("ownerOf");
    expect(calls.args).toEqual([7n]);
    expect(res.owns).toBe(true);
    expect(res.owner).toBe(HOLDER.toLowerCase());
    expect(res.standard).toBe("erc721");

    const no = await checkTokenOwnership({ standard: "erc721", contract: CONTRACT, tokenId: 7n, address: OTHER }, clientWith(HOLDER));
    expect(no.owns).toBe(false);
  });

  test("ERC-1155 uses balanceOf(address,uint256) > 0 instead of ownerOf", async () => {
    const calls: { fn?: string; args?: readonly unknown[] } = {};
    const res = await checkTokenOwnership({ standard: "erc1155", contract: CONTRACT, tokenId: "42", address: HOLDER }, clientWith(3n, calls));
    expect(calls.fn).toBe("balanceOf");
    expect(calls.args).toEqual([HOLDER, 42n]);
    expect(res.owns).toBe(true);
    expect(res.balance).toBe("3");

    const zero = await checkTokenOwnership({ standard: "erc1155", contract: CONTRACT, tokenId: "42", address: HOLDER }, clientWith(0n));
    expect(zero.owns).toBe(false);
    expect(zero.balance).toBe("0");
  });

  test("rejects invalid standard/address/tokenId and missing RPC", async () => {
    await expect(checkTokenOwnership({ standard: "erc20" as never, contract: CONTRACT, tokenId: "1", address: HOLDER }, clientWith(1n))).rejects.toBeInstanceOf(OwnershipQueryError);
    await expect(checkTokenOwnership({ standard: "erc721", contract: "nope", tokenId: "1", address: HOLDER }, clientWith(1n))).rejects.toBeInstanceOf(OwnershipQueryError);
    await expect(checkTokenOwnership({ standard: "erc721", contract: CONTRACT, tokenId: "-1", address: HOLDER }, clientWith(1n))).rejects.toBeInstanceOf(OwnershipQueryError);
    let err: OwnershipQueryError | null = null;
    try {
      await checkTokenOwnership({ standard: "erc721", contract: CONTRACT, tokenId: "1", address: HOLDER }, null);
    } catch (e) {
      err = e as OwnershipQueryError;
    }
    expect(err?.status).toBe(503);
  });
});
