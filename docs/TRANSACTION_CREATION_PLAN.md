# Open Dram desktop · Transaction creation

**Product plan · 18 December 2026**  
An operator can start from Client Orders or New transaction, review the customer's amounts, post once and print one instruction for both parties to sign. One customer transaction can include several asset movements.

## Operator workflow

1. **Identify the parties.** Prefill the assigned operator from the order or the active operator for a new transaction. Allow a local operator name when working as a guest. Search customers by name or ID, or create a customer inline. Reuse the selected customer's ID and generate one for a new customer. Display KYC from the customer record.
2. **Set the terms.** Generate the transaction ID automatically and keep it stable across draft saves and posting. Default the editable transaction date and time to now in the workspace time zone. Record the execution deadline separately from actual completion. Carry over linked order details without asking the operator to enter them again.
3. **Enter movements.** Label both sides from the customer's perspective. Choose AMD or USD as the common valuation currency. Each crypto row has an asset, network, quantity, agreed unit rate and calculated fiat value. Allow additional rows, including the same asset on different networks. Keep reference rates separate from agreed rates.
4. **Choose settlement.** Offer customer account, company account, customer wallet or company wallet. Show the relevant account reference or wallet address. Allow per-movement destinations, transfer references and settlement updates for split deliveries. Keep existing payment methods available.
5. **Review and post.** Show a live summary alongside the form, with a compact summary at narrow desktop widths. Save drafts before KYC approval. Recheck the existing KYC gate and recalculate amounts in the engine on posting. Keep settlement independent from posting and PDF export.
6. **Print or re-export.** Offer Create and export PDF and a separate Export PDF action on the saved transaction. If export fails, retry from the saved record without creating another transaction.

## What the customer sees

| Type        | Customer gives            | Customer receives          | Highlight in review and PDF                         |
| ----------- | ------------------------- | -------------------------- | --------------------------------------------------- |
| Buy         | AMD or USD                | One or more crypto assets  | Total payable including charges                     |
| Sell        | One or more crypto assets | AMD or USD                 | Gross proceeds, deductions and net payout           |
| Exchange    | One or more crypto assets | One or more crypto assets  | Both fiat valuations, signed difference and charges |
| Consultancy | AMD or USD                | One or more named services | Itemized services and total payable                 |

For exchange, calculate **difference = value the customer gives − value the customer receives**, before charges. Label which side is higher. A positive difference means the customer gives more value. Do not add both sides to turnover or silently book a difference as company commission.

## Calculation rules

Use a single calculation for the preview, posted record and PDF. Multiply quantities by agreed rates with decimal arithmetic. Store currency amounts in minor units. Show each amount in the selected currency and sum the rounded line values so the printed rows reconcile.

| Amount             | Calculation                                                                                                |
| ------------------ | ---------------------------------------------------------------------------------------------------------- |
| Gross value        | Sum of crypto line values for Buy or Sell, or service prices for Consultancy. Show both sums for Exchange. |
| Reimbursement      | Exchange commission + network commission + other expenses. Include a description for other expenses.       |
| Company commission | Fixed amount or percentage of the displayed base. Save the mode, input, base and computed amount.          |
| Total compensation | Reimbursement + company commission                                                                         |
| VAT                | Applicable base × configured rate. The examples use 20%.                                                   |
| Charges            | Total compensation + VAT                                                                                   |
| Buy or Consultancy | Gross value + charges                                                                                      |
| Sell               | Gross value − charges. Prevent posting a negative payout.                                                  |

**Proposed calculation defaults for review**

- Use gross value for percentage commissions. For Exchange, use the value the customer gives and show that base next to the percentage. Keep the valuation difference separate from any actual payment until its settlement treatment is agreed.
- Follow the examples for VAT. Use total compensation for Buy, Sell and Exchange. For Consultancy, include the service subtotal as well. Default the additional company commission to zero for Consultancy. Confirm these business rules before release.

### Worked acceptance cases in AMD

| Form            |         Gross value | Reimbursement | Company commission |    VAT | Expected result                                  |
| --------------- | ------------------: | ------------: | -----------------: | -----: | ------------------------------------------------ |
| 1 · Buy         |          11,200,000 |        13,500 |            112,000 | 25,100 | Customer pays **11,350,600**                     |
| 2 · Sell        |          11,200,000 |        13,500 |            112,000 | 25,100 | Deduct 150,600. Customer receives **11,049,400** |
| 3 · Exchange    | 12,500,000 each way |        10,500 |             25,000 |  7,100 | Difference **0**. Charges **42,600**             |
| 4 · Consultancy |              65,000 |        13,500 |                  0 | 15,700 | Customer pays **94,200**                         |

Form 2 follows the agreed net payout rule. Form 3 prints compensation of 135,500 despite itemized amounts totaling 35,500. The test above uses the itemized amounts. Confirm whether a 100,000 charge is missing or the subtotal is a typo.

## Signature and document

- **Customer signed** is an optional checkbox, initially unchecked. Operators may change it after printing. Store the change as a separate operational event so the posted amounts and original document remain intact. Neither state blocks saving, posting, exporting or settling. No upload, signature capture or follow-up workflow.
- Generate a portrait A4 **Հանձնարարություն** in Armenian by default. Offer English and Russian at export independently of the interface language. Keep the existing ledger report available separately.
- Include company details, transaction ID and date, operator, customer name and ID, type, destination, movement or service rows, rates, fees, totals, KYC at posting, execution deadline and customer-facing comments. Exclude internal notes and screening details.
- Always end with two blank, labeled signature areas and printed names for the customer and operator, regardless of checkbox state. Keep them together on the last page. Repeat column headers when rows span pages.
- Preserve the posted data for reprints even if the customer, operator or rates later change. Show current KYC separately in Client Orders.

## Build sequence and release checks

1. **Engine and storage.** Add versioned movement and service rows, calculation tests and posted snapshots. Preserve existing IDs, hashes, draft editing, corrections and voids. Verify old transactions still open and export.
2. **Operator form.** Implement the four layouts, repeatable rows, amounts, validation and review. Preserve internal transfers and other existing ledger actions. Check keyboard use at 1280 × 820 and 960 × 600.
3. **Client Orders and settlement.** Extend order matching beyond one asset and network. Match all agreed rows and the customer. Track KYT where applicable and partial settlement per movement. Keep one queue entry and prevent completion while required movements remain open.
4. **PDF and verification.** Test both checkbox states in all three languages, long comments, multipage rows, reprints and export retries. Run the four cases above plus unequal exchanges, USD rounding, percentage versus fixed fees, pending KYC and partial settlement in local and connected workspaces.
