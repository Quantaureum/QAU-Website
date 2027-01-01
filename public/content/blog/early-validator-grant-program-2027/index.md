---
title: "Early Validator Grant Program: first 100 countries, 5,000 QAU per validator"
description: "Quantaureum is inviting external validator operators from around the world: the first eligible validator from each country to become active on mainnet can earn 5,000 QAU, paid in two tranches after 30 and 90 days of stable operation."
lang: en
author: Quantaureum project
published: "2027-01-01"
hideEditButton: true
---

# Early Validator Grant Program {#early-validator-grant-program}

**Quantaureum mainnet is open for external validators. To broaden geographic decentralization, we are launching an Early Validator Grant Program for up to 100 external validator nodes — one for each country, awarded to the first eligible validator from that country to become active on mainnet.**

## Program at a glance

- **Up to 100 validator slots**, **one per country**
- **5,000 QAU per qualified validator**
- Paid in **two tranches from the activation date**:
  - **2,000 QAU** after 30 days of stable active operation
  - **3,000 QAU** after 90 days
- **Up to 500,000 QAU** total budget, funded from the R2 community account

## Who is eligible

- An external validator on Quantaureum mainnet (chain ID 1668) — not one of the six genesis validators and not a team-operated node
- Self-staked with at least the 32 QAU protocol minimum, and activated through the 4-epoch activation queue
- Running a **high-performance full node**:
  - at least 8 CPU cores
  - at least 16 GB RAM
  - at least 1 TB NVMe SSD
  - at least 100 Mbps symmetric bandwidth
  - a static public IP with inbound TCP port 9000 reachable
  - full sync mode (`syncMode: full`), not a light or pruned snapshot node
- The first eligible validator from each country to become an active validator wins that country's slot
- One application per validator address; one slot per operator/entity

## What "30 days" and "90 days" mean

Both milestones are counted from the day your validator becomes active on mainnet. The first tranche is paid after 30 consecutive days active with no slashing or deactivation; the second tranche is paid after 90 consecutive days. Any deactivation or slashing resets or forfeits eligibility at the program's discretion.

## How to apply

1. Set up and stake your validator node following the [validator onboarding guide](https://github.com/Quantaureum/qau/blob/main/docs/validator-onboarding-guide.md) and the one-command script at `https://quantaureum.com/validator.sh`.
2. Submit the application form at [https://quantaureum.com/validator-grant/](https://quantaureum.com/validator-grant/) with your validator address, payout address, country, node endpoint, hardware details and contact email.
3. Our monitoring script tracks on-chain activation and stable operation. Applications and eligibility are reviewed by the team before each tranche is sent.

The program also tracks validator activation on-chain after launch, so slot order is determined by when the validator becomes active, not by when the form is submitted.

## Program terms

- This is a discretionary community grant program, not an investment, security, deposit or promise of profit; no APY or fiat value is promised.
- Providing false country, hardware or identity information disqualifies the application.
- The program is not available in restricted jurisdictions, may be changed or ended at any time, and is subject to verification of eligibility.
- Never send private keys, keystores or passwords to anyone as part of this program.

We are looking forward to welcoming independent validator operators from every region. See you on mainnet.
