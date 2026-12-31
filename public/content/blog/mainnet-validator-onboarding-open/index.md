---
title: "Mainnet validator onboarding is open"
description: "External operators can now join Quantaureum mainnet as validators: a 32 QAU minimum stake, a one-command setup script, a published seed peer, and open-source tooling and documentation."
lang: en
author: Quantaureum project
published: "2027-01-01"
hideEditButton: true
---

# Mainnet validator onboarding is open {#mainnet-validator-onboarding-is-open}

**Quantaureum mainnet (chain ID 1668) is live with its six genesis validators, and independent validator onboarding is now open. Operators who want to help secure the network can generate a Dilithium3 validator key, stake the 32 QAU protocol minimum, and run a validator node on standard Linux hardware.**

## What is opening

Until today the mainnet validator set was the six genesis validators. External operators can now run their own validator node and join the active validator set on the same network:

- **Minimum stake:** 32 QAU, plus a small amount of QAU for the stake transaction gas. The protocol caps a single validator's stake.
- **Keys:** an encrypted Dilithium3 keystore generated locally with `qauctl`. Mainnet refuses plaintext validator keys.
- **Hardware:** 4 CPU cores, 8 GB RAM, a 500 GB+ SSD and a stable internet connection with inbound TCP port 9000 reachable. These are recommendations from the validator onboarding guide.
- **Network:** a published mainnet seed peer, `quantaureum.com:9000`, plus the signed genesis file served at `https://quantaureum.com/mainnet/genesis.json`.

## How to join

On a fresh Ubuntu 22.04 server, the one-command onboarding script performs preflight checks, installs the pinned release binaries (verified against a SHA-256 manifest), generates your encrypted keystore, checks the funding of your validator address, submits the 32 QAU stake, writes the node configuration and systemd unit, and waits until your validator is active:

```bash
curl -fsSL https://quantaureum.com/validator.sh -o validator.sh
sudo bash validator.sh --dry-run
sudo bash validator.sh
```

A new validator address starts empty. The first run prints the address and stops at the funding check; send at least 32 QAU plus gas to that address on chain ID 1668, then run the same command again to resume. The script is idempotent: keystores, stake, genesis and configuration are reused on re-runs.

The full walkthrough — manual steps, configuration template, genesis hash, key handling, and troubleshooting — is in the [validator onboarding guide](https://github.com/Quantaureum/qau/blob/main/docs/validator-onboarding-guide.md).

## How activation works

A validator enters the active set when the stake transaction is included in a block and that block is synced by the network; no separate approval step is required. You can confirm activation with `qau_qposStatus` on a synced RPC endpoint and by watching for block proposals in your node logs.

## Rewards and early validators

Quantaureum validators earn the protocol's block rewards and transaction fees according to the rules implemented in the open-source client. No APY or return figure is published, and nothing here is a promise of profit.

Any additional early-validator incentive program is a separate announcement and will be published through our official channels. What is open today is validator onboarding itself: the 32 QAU protocol minimum, the public seed peer, the onboarding script, and the documentation in this repository.

## Notes

- The public testnet (chain ID 1669) is currently offline. Mainnet is the live network.
- Keep your keystore and password file backed up offline. Losing either can permanently lock your stake.
- Keep RPC and WebSocket ports bound to localhost; only the P2P port (9000) needs to be reachable.
- Never run two nodes with the same validator key: double-signing is a slashable offence.
- Security reports can be submitted privately through GitHub Security Advisories on the `Quantaureum/qau` repository.

Welcome to the validator set.
