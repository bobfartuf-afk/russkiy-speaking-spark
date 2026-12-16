import { hasLeadingZeroBits, matchesPowPrefix } from "./pow";

type PowRequest = { salt: string; prefix: string; bits: number };

const scope = self as unknown as {
  postMessage: (message: { nonce: number }) => void;
  addEventListener: (type: "message", listener: (event: MessageEvent<PowRequest>) => void) => void;
};

function hashMatches(hash: Uint8Array, { prefix, bits }: PowRequest): boolean {
  if (prefix === "0000" && bits === 16) return hash[0] === 0 && hash[1] === 0;
  if (prefix && bits === prefix.length * 4) return matchesPowPrefix(hash, prefix);
  return hasLeadingZeroBits(hash, bits);
}

async function solve(request: PowRequest): Promise<number> {
  const { salt, bits } = request;
  if (bits <= 0) return 0;
  try {
    if (typeof WebAssembly !== "object" || typeof WebAssembly.instantiate !== "function") {
      throw new Error("WebAssembly is unavailable");
    }
    const { createSHA256 } = await import("hash-wasm");
    const hasher = await createSHA256();
    for (let nonce = 0; ; nonce += 1) {
      hasher.init();
      hasher.update(`${salt}:${nonce}`);
      if (hashMatches(hasher.digest("binary"), request)) return nonce;
    }
  } catch {
    const { solvePowWithSubtle } = await import("./pow");
    return solvePowWithSubtle(salt, bits, 800);
  }
}

scope.addEventListener("message", (event) => {
  void solve(event.data).then((nonce) => scope.postMessage({ nonce }));
});
