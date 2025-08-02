// grinder.js
const {
  Worker,
  isMainThread,
  parentPort,
  workerData,
  threadId,
} = require("worker_threads");
const os = require("os");

// Lazy-load web3 to avoid unnecessary import in worker thread mode
let Keypair;
if (!isMainThread) {
  Keypair = require("@solana/web3.js").Keypair;
}

const suffixToMatch = "bonk"; // Change this to your desired suffix

if (isMainThread) {
  const threads = os.availableParallelism
    ? os.availableParallelism()
    : os.cpus().length;
  console.log(
    `🔍 Searching for public key ending with '${suffixToMatch}' using ${threads} threads...`
  );
  const workers = [];

  function startWorker() {
    return new Promise((resolve) => {
      const worker = new Worker(__filename, {
        workerData: { suffix: suffixToMatch },
      });

      worker.on("message", (msg) => {
        if (msg.done) {
          console.log(`✅ Match found: ${msg.pubkey}`);
          console.log(`🔐 Secret key: [${msg.secretKey.join(", ")}]`);
          workers.forEach((w) => w.terminate());
          resolve();
        } else {
          console.log(`[Worker ${msg.threadId}] ${msg.status}`);
        }
      });

      workers.push(worker);
    });
  }

  (async () => {
    const jobs = [];
    for (let i = 0; i < threads; i++) {
      jobs.push(startWorker());
    }
    await Promise.any(jobs);
  })();
} else {
  function isMatch(pubKey, suffix) {
    return pubKey.endsWith(suffix);
  }

  function grind(suffix) {
    let attempts = 0;
    while (true) {
      const keypair = Keypair.generate();
      const pubkey = keypair.publicKey.toBase58();
      attempts++;

      if (isMatch(pubkey, suffix)) {
        parentPort.postMessage({
          done: true,
          pubkey,
          secretKey: Array.from(keypair.secretKey),
        });
        break;
      }

      if (attempts % 10000 === 0) {
        parentPort.postMessage({
          threadId,
          status: `Tried ${attempts} keys...`,
        });
      }
    }
  }

  grind(workerData.suffix);
}
