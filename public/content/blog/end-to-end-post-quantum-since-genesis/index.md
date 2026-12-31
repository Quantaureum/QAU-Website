---
title: "End-to-end post-quantum, since genesis"
description: "The industry is planning a cryptography migration with real deadlines attached. Quantaureum's mainnet started post-quantum — wallet, transactions, consensus, networking — and just closed out 22 independently reported security findings."
lang: en
author: Quantaureum project
published: "2026-12-16"
hideEditButton: true
---

# End-to-end post-quantum, since genesis {#end-to-end-post-quantum-since-genesis}

**The industry is planning a cryptography migration with real deadlines attached. Quantaureum's mainnet started post-quantum — wallet, transactions, consensus, networking — and just closed out 22 independently reported security findings.**

## What December actually told us {#what-december-actually-told-us}

Cryptography had a loud December.

US agencies issued guidance. A joint statement from Amazon, Anthropic, Apple, Cloudflare, Google, Microsoft, OpenAI and Oracle backed the government's push toward NIST's post-quantum standards. Anthropic published research describing ways a future quantum computer could *theoretically* be used to attack the lattice mathematics behind those standards — and said plainly that the findings "do not have practical, real-world consequences for today's security systems." A separate joint statement from Anthropic and OpenAI confirmed that weaknesses had been found in "some of the cryptography that protects the internet," while stating they "aren't an immediate threat to the public" and "do not affect NIST's post-quantum standards."

And a paper appeared estimating how a network of fault-tolerant quantum computers could recover a secp256k1 private key in about 21 seconds.

Here is the part that matters: **no public evidence shows any elliptic-curve signature being broken today.** The December paper is a resource estimate, not a demonstration. NIST's own transition report states that "there are no existing cryptanalytically relevant quantum computers." Nobody credible is claiming your keys were stolen yesterday.

But nobody credible is saying "wait, either." NIST's December 3 statement said it "remains confident in the security of our post-quantum cryptography standards," called for the ecosystem to "aggressively accelerate," and promised "a revised and more aggressive deprecation timeline." The message from every serious party is the same: nothing is broken, and the move is urgent anyway.

## The calendar is the story {#the-calendar-is-the-story}

NIST's final transition report, IR 8547 (October 2026), puts dates on it:

> "NIST will deprecate quantum-vulnerable public-key cryptography after 2030 and disallow its use under NIST standards and guidelines after 2035."

Executive Order 14412 (June 2026) directs US federal agencies to move high-value systems to post-quantum key establishment by the end of 2030 and signatures by the end of 2031. These deadlines bind US federal systems — not the world. But federal procurement moves vendors, vendors move infrastructure, and infrastructure sets the defaults everyone else inherits.

A signature algorithm is not a config flag. For a blockchain, replacing the signature scheme means touching wallets, transaction formats, consensus rules, and every key that ever existed. Migrations like this take years. The deadlines say those years start now.

## What the rest of the industry is doing {#what-the-rest-of-the-industry-is-doing}

Bitcoin and Ethereum still sign transactions with secp256k1 ECDSA today. That is not a criticism — it is the state of the art for chains with enormous installed bases, and the work underway is real:

- Nine Bitcoin Core contributors published a joint statement in December saying, "We intend to draft a set of proposals by the end of January 2027." BIP-360 remains a draft.
- Ethereum's own post-quantum page says "No known quantum computer can break Ethereum today," notes that "post-quantum accounts are being tested now," and targets the first half of 2027.

There are pioneers, too. QRL and Mochimo have run chains with hash-based post-quantum signatures since 2018. Different trade-offs; we respect them. Hash-based signatures are conservative and well-understood, at the cost of large signatures and one-time key use patterns.

So the field looks like this: two giant chains planning multi-year migrations, a pair of hash-based pioneers, and everyone else somewhere earlier on the curve. Planning a migration is honest work. It just isn't the only path.

## Genesis, post-quantum {#genesis-post-quantum}

Quantaureum took a different path: the current mainnet started post-quantum and never carried a classical-signature era.

The facts are checkable on a public RPC. The genesis block is height 0, hash `0x2831ed7a1b55807e10175367861b956e50ec131c306d22c67577c8bad82596b1`, timestamped **September 7, 2026, 21:20 UTC**, on chain ID 1668. Every transaction since has carried a Dilithium signature. Transactions signed with ECDSA are rejected at the protocol level — the transaction pool enforces signature length and rejects legacy-sized signatures outright.

One disclosure, because we would rather say it than have you dig for it: Quantaureum as a project dates back to February 2024, and the current chain is a relaunch with rotated keys. The genesis facts above describe this chain — the one that has existed since September 7, 2026 — and that chain has been post-quantum from its first block.

## End to end, layer by layer {#end-to-end-layer-by-layer}

"Post-quantum" claims usually mean one layer. Quantaureum's claim is about the whole stack — wallet → transaction → validator:

| Layer | Cryptography |
|---|---|
| Wallet (browser extension) | Dilithium3, compiled from the same circl code the node runs |
| Wallet (mobile) | Dilithium3 through Go bindings calling the same circl library |
| Transaction signatures | CRYSTALS-Dilithium3 (round-3); 1,952-byte public keys, 3,293-byte signatures |
| Consensus | Each validator signs blocks and votes with its own Dilithium3 key; stake-weighted quorum finality |
| Node identity | Dilithium3 keys |
| Peer-to-peer transport | Ephemeral CRYSTALS-Kyber768 key establishment, Dilithium3-signed, AES-256-GCM traffic |

The wallet part deserves a note, because "post-quantum chain with a classical wallet" is a common compromise. The browser extension signs with Dilithium3 compiled from the same circl source the node runs — same 1,952-byte public keys, same 3,293-byte signatures. The mobile app signs through Go bindings that call the same circl library. The algorithm is not re-implemented, and there is no EC keypair doing the signing.

On consensus, there is no committee signature to trust: each validator signs with its own key, and finality comes from a stake-weighted quorum of those individual signatures. You can read that path in the code.

Node-to-node, every connection encapsulates to a fresh ephemeral Kyber768 key that the initiator signs with its Dilithium3 node identity, after which traffic is protected with AES-256-GCM.

## What we are not claiming {#what-we-are-not-claiming}

Precision is worth more than adjectives, so here are the edges of the claim.

**Round-3 formats, not FIPS wire formats.** The network runs CRYSTALS-Dilithium3 and CRYSTALS-Kyber768 in their round-3 parameter sets, implemented with Cloudflare's circl library. These are the schemes NIST standardized as ML-DSA (FIPS 204) and ML-KEM (FIPS 203) — same family, same core hardness assumptions. But the round-3 wire formats are not interoperable with the final FIPS formats: signatures run 3,293 bytes versus 3,309, and the security parameter differs. So we do not label the chain "FIPS compliant," and you shouldn't accept that label from anyone running round-3 formats.

**Protocol-level paths, scoped.** The umbrella statement covers the protocol's authorization paths: transactions, blocks, votes, finality, and node-to-node handshakes. Smart-contract precompiles (including secp256k1's ecrecover for contract use) and the RPC's standard TLS are outside that statement.

**Decentralization status, stated plainly.** Mainnet runs with six genesis validator nodes. They are held by early supporters and operated by the team. *Update (2027-01-01):* independent validator onboarding is now open on mainnet — see the validator onboarding guide in the repository (`docs/validator-onboarding-guide.md`). We would rather state this than inflate it.

**No immunity, ever.** Our cryptography is lattice-based, and Anthropic's research is about lattices. NIST — after reviewing that research — says it remains confident in the post-quantum standards. Our position is simple: we follow the NIST standards, and if NIST's guidance changes, we change with it.

## The December security campaign {#the-december-security-campaign}

A chain asking you to reconsider its cryptography should be willing to be attacked. In December, we were.

External researchers submitted reports through GitHub's private vulnerability reporting across two batches. The result: **22 distinct findings, all fixed.** One was Critical — failed stake transactions could create unbacked validator weight — and eight were High, including an unverifiable attestation census, a frozen bridge quorum threshold, and SDK address derivation that was incompatible with the node. Each fix went through an independent audit process with more than 30 review rounds and a two-consecutive-clean-round termination rule before it merged.

The full lists, with every finding named, are public:

- [Release: GHSA security fixes — 19 community-reported vulnerabilities resolved](https://github.com/Quantaureum/qau/releases/tag/ghsa-security-fixes-2026-12-14)
- [Release: GHSA security fixes — batch 2 (QNT-11/12/13)](https://github.com/Quantaureum/qau/releases/tag/ghsa-security-fixes-2026-12-15)

Both reporters are credited by name in the release notes — @santigita (Voxy) and Dirga (AirdropGlobe) — because responsible disclosure deserves attribution. Bounties totaling **17,000 QAU** have been paid on-chain, and both recipients have confirmed receipt. We have raised the bounty pool to **100,000 QAU** — 0.5% of the 20,000,000 QAU supply — with a full one-time payout once a fix is verified: no vesting, no lockup, no installments.

One more honest line, taken from our security policy itself: QAU has no public market and no established price today, so we describe bounties as recognition plus a future allocation, not a cash equivalent. Researchers can weigh that on the facts.

## Verify it yourself {#verify-it-yourself}

Every claim above is checkable without trusting us.

- **Clone the node and run the tests.** They pin the signature scheme, the 1,952-byte public keys and 3,293-byte signatures, and the rejection of ECDSA-sized signatures: [github.com/Quantaureum/qau](https://github.com/Quantaureum/qau)
- **Check the genesis.** Call `eth_getBlockByNumber("0x0")` on a public RPC and confirm the timestamp `0x6a9f2a80` — September 7, 2026, 21:20 UTC.
- **Read the release notes** for all 22 findings, linked above.

## Start here {#start-here}

If you want to hold keys on a chain that was born post-quantum:

- **Wallet**: download from [quantaureum.com](https://quantaureum.com)
- **Code**: [github.com/Quantaureum/qau](https://github.com/Quantaureum/qau)
- **Security & bug bounty**: [quantaureum.com/bug-bounty](https://quantaureum.com/bug-bounty) — reports go through GitHub's private vulnerability reporting or security@quantaureum.com

The industry has deadlines to hit. This chain already met its own, at genesis.
