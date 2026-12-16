import { hasLeadingZeroBits, solvePowWithSubtle } from "./pow";

type PowRequest = { salt: string; bits: number };

const scope = self as unknown as {
  postMessage: (message: { nonce: number }) => void;
  addEventListener: (type: "message", listener: (event: MessageEvent<PowRequest>) => void) => void;
};

async function solve({ salt, bits }: PowRequest): Promise<number> {
  try {
    if (typeof WebAssembly !== "object") throw new Error("WebAssembly is unavailable");
    const { createSHA256 } = await import("hash-wasm");
    const hasher = await createSHA256();
    for (let nonce = 0; ; nonce += 1) {
      hasher.init();
      hasher.update(`${salt}:${nonce}`);
      if (hasLeadingZeroBits(hasher.digest("binary"), bits)) return nonce;
    }
  } catch {
    return solvePowWithSubtle(salt, bits);
  }
}

scope.addEventListener("message", (event) => {
  void solve(event.data).then((nonce) => scope.postMessage({ nonce }));
});
