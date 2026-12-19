/** KYC + Sumsub BYOK strings (CASP_KYC_CREATE_AND_BYOK). Spread into ../en.ts. */
export const kycEn = {
  "settings.kyc.sumsub.title": "Integrations · Sumsub",
  "settings.kyc.sumsub.empty":
    "Customers can still be created with Manual KYC. Connect Sumsub to generate hosted verification links.",
  "settings.kyc.sumsub.connect": "Connect Sumsub",
  "settings.kyc.sumsub.showMe": "Show me how",
  "settings.kyc.sumsub.displayName": "Display name",
  "settings.kyc.sumsub.environment": "Environment",
  "settings.kyc.sumsub.appToken": "App token",
  "settings.kyc.sumsub.appSecret": "Secret key",
  "settings.kyc.sumsub.levelName": "Level name",
  "settings.kyc.sumsub.levelHint":
    "The exact Sumsub level name, case-sensitive. One level is used for every new customer.",
  "settings.kyc.sumsub.keysHint":
    "Keys are encrypted in this computer's keychain. They are never written to the vault folder or the ledger.",
  "settings.kyc.sumsub.default": "Make Sumsub the default for new customers",
  "settings.kyc.sumsub.save": "Test and connect",
  "settings.kyc.sumsub.rotateTitle": "Rotate Sumsub keys",
  "settings.kyc.sumsub.token": "Token",
  "settings.kyc.sumsub.level": "Level",
  "settings.kyc.sumsub.lastTest": "Last test",
  "settings.kyc.sumsub.testOk": "Passed · {when}",
  "settings.kyc.sumsub.testFail": "Failed · {when}",
  "settings.kyc.sumsub.test": "Test",
  "settings.kyc.sumsub.rotate": "Rotate keys",
  "settings.kyc.sumsub.disconnect": "Disconnect",
  "settings.kyc.sumsub.disconnectBody":
    "New customers fall back to Manual KYC. The keys stay encrypted on this computer until you rotate them, and existing KYC records are kept.",
  "settings.kyc.sumsub.reconnect": "Reconnect",
  "settings.kyc.sumsub.disabled": "Disconnected",
  "settings.kyc.sumsub.active": "Connected",
  "settings.kyc.sumsub.webhook":
    "This app has no public web address, so Sumsub cannot call it back. When the client has finished, open the customer and press Fetch status.",
  "settings.kyc.sumsub.keysMissing":
    "The keys for this connection are not on this computer. Use Rotate keys to enter them here.",
  "settings.kyc.sumsub.noKeychain":
    "This computer has no system keychain available, so Sumsub keys cannot be stored safely here.",
  "settings.kyc.default.title": "Default KYC method",
  "settings.kyc.default.hint":
    "Used for every new customer. Manual KYC and “Create without KYC” stay available on the new-customer form.",
  "settings.kyc.default.sumsubDisabled": "Connect Sumsub first",
  "settings.kyc.role.title": "Desk role on this computer",
  "settings.kyc.role.hint":
    "Operators cannot book a trade until the customer's KYC is approved. Compliance and owners can approve with a written reason, which is recorded on the KYC ledger.",
  "settings.localUser.title": "Local account",
  "settings.localUser.hint":
    "Recorded as the Operator on new transactions in this vault. The role sets what you may approve.",
  "settings.localUser.setup":
    "This vault has no local account yet. Add one so new transactions name you as the Operator.",
  "settings.localUser.saved": "Account saved",

  "kyc.method.sumsub.hint":
    "Create the customer and a hosted Sumsub link to send to the client.",
  "kyc.method.manual.hint":
    "Record the document check yourself, on the same form.",
  "kyc.method.skip.hint":
    "Create the customer only. KYC can start later; booking stays locked.",

  "kyc.err.SUMSUB_AUTH":
    "Token rejected. Open Settings and check the Sumsub keys.",
  "kyc.err.SUMSUB_LEVEL":
    "Sumsub does not know the level “{level}”. Check the level name in Settings.",
  "kyc.err.SUMSUB_DUPLICATE":
    "Sumsub already has an applicant for this customer.",
  "kyc.err.SUMSUB_NOT_FOUND": "Sumsub could not find this applicant.",
  "kyc.err.SUMSUB_RATE_LIMIT":
    "Sumsub is limiting requests. Try again in a minute.",
  "kyc.err.SUMSUB_TIMEOUT": "Sumsub did not answer in time.",
  "kyc.err.SUMSUB_NETWORK":
    "Could not reach Sumsub. Check the internet connection.",
  "kyc.err.SUMSUB_REJECTED": "Sumsub refused the request.",
  "kyc.err.SUMSUB_ENV_MISMATCH":
    "This token belongs to the other environment. Switch between Sandbox and Production.",
  "kyc.err.SUMSUB_KEYS_MISSING":
    "The Sumsub keys are not on this computer. Rotate keys in Settings.",
  "kyc.err.SECRETS_UNAVAILABLE":
    "This computer's keychain is not available, so Sumsub cannot be used here.",
  "kyc.err.NOT_CONNECTED": "Sumsub is not connected.",
  "kyc.err.VALIDATION": "Fill in the token, the secret key and the level name.",
  "kyc.err.generic": "Something went wrong.",

  "kyc.new.type": "Type",
  "kyc.new.section": "KYC",
  "kyc.new.createLink": "Create and generate link",
  "kyc.new.createManual": "Create and save KYC",
  "kyc.new.createOnly": "Create customer",
  "kyc.new.withoutKyc": "Create without KYC",
  "kyc.new.useManual": "Use manual KYC instead",
  "kyc.new.useSumsub": "Use Sumsub link instead",
  "kyc.new.skipNote":
    "Only the customer is created. Booking stays locked until KYC is approved.",
  "kyc.recap.connection": "Connection",
  "kyc.recap.level": "Level",
  "kyc.recap.sends": "Sent to Sumsub as hints",
  "kyc.recap.none": "Nothing yet — add an email or phone so Sumsub can prefill",
  "kyc.recap.ttl":
    "The link works for 30 minutes. You can issue a new one from the customer page.",

  "kyc.manual.title": "Manual KYC",
  "kyc.manual.status": "Decision",
  "kyc.manual.aml": "AML screening",
  "kyc.manual.docType": "Document type",
  "kyc.manual.docCountry": "Document country",
  "kyc.manual.docValidUntil": "Valid until",
  "kyc.manual.nameOnDoc": "Name on document",
  "kyc.manual.dobOnDoc": "Date of birth on document",
  "kyc.manual.reason": "Reason",
  "kyc.manual.reasonHint": "Required when rejecting.",
  "kyc.manual.save": "Save manual KYC",

  "kyc.panel.title": "KYC",
  "kyc.panel.none": "No KYC record yet.",
  "kyc.panel.method": "Method",
  "kyc.panel.level": "Level",
  "kyc.panel.link": "Verification link",
  "kyc.panel.copy": "Copy link",
  "kyc.panel.copied": "Link copied",
  "kyc.panel.expires": "Expires {when}",
  "kyc.panel.expired": "Link expired",
  "kyc.panel.fetch": "Fetch status",
  "kyc.panel.newLink": "Generate new link",
  "kyc.panel.retry": "Retry Sumsub",
  "kyc.panel.startSumsub": "Start Sumsub",
  "kyc.panel.useManual": "Use manual instead",
  "kyc.panel.override": "Approve with override…",
  "kyc.panel.overridden": "approved (overridden)",
  "kyc.panel.overrideReason": "Override reason: {reason}",
  "kyc.panel.lastFetched": "Last fetched {when}",
  "kyc.panel.fetchHint":
    "There is no webhook on desktop. Press Fetch status after the client finishes.",
  "kyc.panel.history": "KYC history",
  "kyc.panel.doc": "Document",
  "kyc.panel.aml": "AML",
  "kyc.panel.verifiedAt": "KYC approved at",
  "kyc.panel.fetched": "Status updated from Sumsub.",
  "kyc.banner.linked": "Sumsub link ready. Copy it and send it to the client.",
  "kyc.banner.failed":
    "Customer saved. Sumsub did not start. Retry the link or finish KYC manually.",
  "kyc.banner.manual": "Manual KYC saved — {status}",

  "kyc.event.applicant.created": "KYC record created",
  "kyc.event.applicant.link_issued": "Link issued",
  "kyc.event.applicant.status_changed": "Status changed",
  "kyc.event.applicant.fetched": "Fetched from Sumsub",
  "kyc.event.applicant.manual_override": "Override",
  "kyc.event.provider.fetch_requested": "Fetch requested",
  "kyc.event.provider.connected": "Sumsub connected",
  "kyc.event.provider.disabled": "Sumsub disconnected",
  "kyc.event.provider.tested": "Connection tested",

  "kyc.override.title": "Approve KYC with an override",
  "kyc.override.body":
    "This approves {name} from now on. It is recorded as an override, not as a Sumsub result, and the next booking will not ask again.",
  "kyc.override.reasonCode": "Reason type",
  "kyc.override.reason": "Why is this person approved?",
  "kyc.override.confirm": "Approve with override",
  "kyc.override.forbidden":
    "Only compliance or the owner can override. The desk role on this computer is operator.",

  "kyc.gate.locked":
    "KYC not approved ({status}). This customer cannot be booked yet.",
  "kyc.gate.operator":
    "Ask compliance to approve this customer, or finish KYC on the customer page.",
  "kyc.gate.override": "Override KYC to book",
  "kyc.gate.openUser": "Open customer",

  "subjects.filter.kyc": "KYC",
  "subjects.filter.kycAll": "Any KYC",

  "help.kycTour": "KYC & Sumsub tour",
  "help.kycGuides": "KYC guides",
  "help.kycGuides.hint":
    "Full guides with diagrams open on the Open Dram website, in your language.",
  "help.guide.kyc-overview": "KYC in Open Dram",
  "help.guide.sumsub-byok": "Connect Sumsub with your own keys",
  "help.guide.kyc-new-user": "Create a customer with KYC",
  "help.guide.kyc-booking-gate": "Booking and KYC overrides",
  "help.guide.kyc-reference": "KYC data reference",

  "tour.kyc.title": "KYC on every customer",
  "tour.kyc.body":
    "Each customer shows a KYC badge. Nobody can be booked until it says Approved. Help → KYC & Sumsub tour shows the whole flow.",
  "tourKyc.step1.title": "Connect Sumsub once",
  "tourKyc.step1.body":
    "Paste your own Sumsub app token, secret key and level name. Open Dram tests them and keeps them in this computer's keychain.",
  "tourKyc.step2.title": "Pick the default method",
  "tourKyc.step2.body":
    "Sumsub link, Manual KYC or no KYC. The new-customer form uses it automatically — there is no method picker to click through.",
  "tourKyc.step3.title": "Who is at the desk",
  "tourKyc.step3.body":
    "Operators cannot book until KYC is approved. Compliance and the owner can approve with a written reason.",
  "tourKyc.step4.title": "New customer: person or company first",
  "tourKyc.step4.body":
    "Choose the type, fill in identity, then Create. With Sumsub as default, the link is ready on the customer page.",
  "tourKyc.step5.title": "Two ways out, always",
  "tourKyc.step5.body":
    "“Create without KYC” saves only the customer. “Use manual KYC instead” swaps in the manual fields on the same form.",
  "tourKyc.step6.title": "The customer's KYC panel",
  "tourKyc.step6.body":
    "The badge moves link sent → pending → approved, needs documents or rejected. Copy the link, press Fetch status, or finish manually.",
  "tourKyc.step7.title": "Booking is locked until approved",
  "tourKyc.step7.body":
    "Operators see a lock. Compliance can override with a reason: the KYC event is written first, then the trade.",
  "tourKyc.step8.title": "Read the full guide",
  "tourKyc.step8.body":
    "Every step, failure case and diagram is in the KYC guides on the website.",
  "tourKyc.openGuide": "Open the full guide",
} as const;
