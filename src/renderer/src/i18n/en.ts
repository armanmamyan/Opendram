import { aiEn } from "./ai/en";
import { kycEn } from "./kyc/en";
import { opsEn } from "./ops/en";
import { dealEn } from "./deal/en";
export const en = {
  "firstRun.choose": "How do you want to work?",
  "firstRun.teamHint":
    "Work on the same customer records and transactions online. Connect Supabase or join with a link from your team.",
  "firstRun.returning": "Already a member? Open a saved workspace or sign in",
  "workspace.step.team": "Team",
  "workspace.teamHint":
    "You’ll be the owner. Enter your email and a name your team will recognize. Next, connect a dedicated Supabase project.",
  "workspace.details": "Sign-in details",
  "workspace.detailsHint":
    "Use this link to sign in on another device. It contains the workspace address, not your email or password. New members need an invitation instead.",
  "workspace.recoveryHint":
    "Choose a new password to regain access to your workspace.",
  "workspace.connecting": "Configuring project…",
  "workspace.close": "Close workspace",
  "workspace.finish": "Go to dashboard",
  "workspace.members": "Team access",
  "workspace.invites": "Pending invitations",
  "workspace.activeMembers": "Members",
  "workspace.linkOnce":
    "Copy the link now. You won’t be able to view it again.",
  "workspace.dismissLink": "Close without copying",
  "workspace.removeHint":
    "{email} will lose access to this workspace. Their records will stay in the ledger.",
  "workspace.error.MEMBER_NOT_FOUND":
    "This person is no longer a member. Refresh the list.",
  "workspace.error.WORKSPACE_SWITCHED":
    "The workspace changed. Check which team is open and try again.",
  "workspace.error.IMPORT_NOT_FOUND":
    "Select the source folder again to restart the import.",
  "workspace.error.INVALID_IMPORT":
    "Select an Open Dram vault or backup folder.",
  "workspace.error.EVIDENCE_TRANSFER_FAILED":
    "Couldn’t transfer the file. Check your connection and try again.",
  "workspace.guide.work":
    "Once you join, open Customers or Transactions to see the team’s records. Changes appear automatically while you’re online.",
  "workspace.newLink": "Create another invitation",
  "settings.pack.am": "Armenia (AM-2026)",
  "settings.pack.euMica": "EU MiCA (EU-MICA-2026)",
  "settings.pack.ge": "Georgia (GE-2026)",
  "settings.pack.generic": "General",
  "settings.pack.personal": "Custom",
  "subjects.transactionCount": "Transactions · {count}",
  "common.fileSizeKB": "{size} KB",
  "common.invalidField": "Check the value in this field.",
  "common.minimum": "Enter at least {min}.",
  "common.maximum": "Enter no more than {max}.",
  "workspace.leaveTitle": "Leave setup before setting a password?",
  "workspace.leaveHint":
    "Your project is connected. You can leave now and continue later from the start screen or the Team workspace window.",
  "workspace.leaveSetup": "Leave setup",
  "workspace.connectProject": "Connect project",
  "workspace.exitTitle": "Sign out of this workspace?",
  "workspace.exitHint":
    "To come back on this device, you’ll only need your email and password.",
  "workspace.reconnecting": "Connection lost. Retrying…",
  "workspace.notesConflict":
    "This record changed while you were writing. Your draft is above. Copy anything you want to keep before using the saved notes below.",
  "workspace.discardNotes": "Discard my draft and use saved notes",
  "workspace.recordConflict":
    "This record changed while you were editing it. Copy your changes, then reopen the record to see the latest version.",
  "workspace.kycOperator":
    "Only the owner or a compliance officer can confirm the results of these checks.",
  "workspace.error.INVALID_STORED_RECORD":
    "Some records are missing or unreadable. Ask the owner to check the workspace backup.",
  "workspace.error.WORKSPACE_CHAIN_BROKEN":
    "The history check failed. Ask the owner to verify the latest backup before making changes.",
  "workspace.error.IMPORT_INCOMPLETE":
    "Some records or files are missing. Select the same vault again to resume the import.",
  "workspace.error.IMPORT_MANIFEST_MISMATCH":
    "The vault changed during import. Discard the pending import and start again.",
  "workspace.error.INVALID_NAME":
    "Enter a workspace name of up to 120 characters.",
  "workspace.error.WORKSPACE_REQUEST_FAILED":
    "Couldn’t complete the request. Check your connection and try again.",
  "common.revision": "Version {number}",
  "activity.changed": "Record updated",
  "activity.subject.created": "Customer added",
  "activity.subject.updated": "Customer details updated",
  "activity.subject.closed": "Customer profile closed",
  "activity.subject.hard_deleted": "Customer deleted",
  "activity.subject.file_attached": "File attached to customer",
  "activity.subject.file_removed": "File removed from customer",
  "activity.wallet.created": "Wallet added",
  "activity.wallet.updated": "Wallet updated",
  "activity.case.created": "Case opened",
  "activity.case.updated": "Case updated",
  "activity.order.created": "Order created",
  "activity.order.updated": "Order updated",
  "activity.order.status_changed": "Order status changed",
  "activity.order.sourcing_linked": "Purchase linked to order",
  "activity.tx.posted": "Transaction recorded",
  "activity.tx.voided": "Transaction voided",
  "activity.tx.adjusted": "Transaction corrected",
  "activity.tx.draft_created": "Transaction draft saved",
  "activity.tx.draft_deleted": "Transaction draft deleted",
  "activity.tx.draft_updated": "Transaction draft updated",
  "activity.tx.posted_on_broken_chain":
    "Transaction recorded with a history warning",
  "activity.link.subject_wallet.set": "Wallet linked to customer",
  "activity.link.subject_wallet.removed": "Wallet unlinked from customer",
  "activity.link.subject_tx.set": "Transaction linked to customer",
  "activity.link.subject_tx.removed": "Transaction unlinked from customer",
  "activity.link.wallet_tx.set": "Transaction linked to wallet",
  "activity.link.wallet_tx.removed": "Transaction unlinked from wallet",
  "activity.rate.recorded": "Exchange rate recorded",
  "activity.rate.removed": "Exchange rate removed",
  "activity.org.updated": "Organization settings updated",
  "activity.vault.created": "Vault created",
  "activity.vault.chain_broken": "Transaction history check failed",
  "activity.kyc.chain_broken": "KYC history check failed",
  "activity.kyc.default_method_set": "Default KYC method changed",
  "activity.kyt.added": "Transaction check added",
  "activity.kyt.overridden": "Transaction review updated",
  "activity.kyt.removed": "Transaction check removed",
  "activity.kyt.sumsub_scored": "Sumsub assessed the transaction",
  "activity.risk.assessed": "Risk assessed",
  "activity.risk_form.created": "Risk questionnaire created",
  "activity.risk_form.updated": "Risk questionnaire updated",
  "activity.pack.changed": "Jurisdiction changed",
  "activity.pack.customized": "Custom fields updated",
  "activity.pack.overridden": "Field settings changed",
  "activity.seed.installed": "Sample data added",
  "activity.seed.removed": "Sample data removed",
  "activity.workspace.imported": "Vault imported into workspace",
  "workspace.step.connect": "Connect project",
  "workspace.step.password": "Password",
  "workspace.step.invite": "Invitations",
  "workspace.openProjects": "Open Supabase",
  "workspace.openKeys": "Open API Keys",
  "workspace.tokenPrivacy":
    "Open Dram doesn’t save your token. Revoke it in Supabase after setup.",
  "workspace.revokePat": "You can now revoke the setup token in Supabase.",
  "workspace.upgradeHint":
    "Open Dram will apply pending database changes, update Auth settings and redeploy the workspace function in this project.",
  "workspace.recoverHint":
    "Use the team’s existing Supabase project and the owner’s email. Open Dram will update the project setup before you reset your password.",
  "workspace.error.INVALID_SCOPED_PAT":
    "Enter a scoped personal access token starting with sbp_fc. Create one for this project in Supabase.",
  "workspace.error.PAT_REJECTED":
    "Supabase rejected the access token. Copy the entire token or generate a new one for this project.",
  "workspace.error.PAT_PERMISSION_DENIED":
    "Supabase denied access. Check that the token covers this project and that both the token and your account have the permissions shown below.",
  "workspace.openTokens": "Open access tokens",
  "workspace.projectUrl":
    "Paste the Project URL from Connect or enter the 20-letter project ID.",
  "workspace.error.AUTH_UNAVAILABLE":
    "Sign-in is temporarily unavailable. Try again in a few minutes.",
  "workspace.error.AUTH_ADMIN_FAILED":
    "Couldn’t create a link. Check the email and the project’s authentication settings.",
  "workspace.error.VAULT_NOT_FOUND":
    "Choose the vault folder that contains vault.yaml.",
  "workspace.error.IMPORT_HAS_UNRESOLVED_RECORDS":
    "Some files or links refer to missing records. Check the original vault and try again.",
  "workspace.team": "Team and invites",
  "workspace.start": "Create or join a workspace",
  "workspace.createHint":
    "For owners. Connect a dedicated Supabase project, set a password, then invite teammates.",
  "workspace.joinHint":
    "Paste your invitation or recovery link and set a new password. You don’t need a Supabase account.",
  "workspace.signInHint": "For members. Use your workspace email and password.",
  "workspace.switch": "Open another workspace",
  "workspace.tools": "Import, backup and maintenance",
  "workspace.importHint":
    "To move an existing vault, import it before editing the new workspace. Keep the original folder as a backup.",
  "workspace.activeHint":
    "Everyone works in the same ledger. Changes appear automatically while you’re online.",
  "workspace.connected": "{name} · {role} · Shared online",
  "workspace.ownerEmail": "Owner’s email",
  "workspace.keyHint":
    "Copy the publishable key from Settings → API Keys. Never enter a secret key (sb_secret_…).",
  "workspace.tokenHint":
    "Limit the token to this project and set its expiry. Select “Read and write” for each permission below.",
  "workspace.seatHint":
    "Include yourself. Each pending invitation also takes a seat. You can change the limit later.",
  "workspace.activate": "Set password and open workspace",
  "workspace.activateHint":
    "Your project is connected. Choose a password for your owner account. You can invite teammates next.",
  "workspace.resume": "Finish opening your workspace",
  "workspace.passwordSaved":
    "Supabase saved your password. Try again to open the workspace. You won’t need to enter it again.",
  "workspace.leavePendingTitle": "Leave before the workspace opens?",
  "workspace.leavePendingHint":
    "Your password is saved. You can continue later, but you may need to paste your access token again.",
  "workspace.error.PASSWORD_WEAK":
    "Supabase rejected this password. Use a stronger password that meets the project’s requirements.",
  "workspace.error.PASSWORD_UNCHANGED":
    "This is already your password. Choose a different password to continue.",
  "workspace.error.ACTIVATION_DENIED":
    "The workspace rejected your session. Check the project’s Edge Function logs before retrying.",
  "workspace.error.ACTIVATION_FUNCTION":
    "The workspace function is missing or failed to start. The project owner can redeploy it from Open Dram.",
  "workspace.error.WORKSPACE_INITIALIZATION_FAILED":
    "The workspace couldn’t create its first ledger. Keep this window open. The owner can use “Update project setup” in the latest version of Open Dram, then try again.",
  "workspace.error.ACTIVATION_FAILED":
    "The workspace service couldn’t finish connecting. If this continues, ask the project owner to check the Supabase Edge Function logs.",
  "workspace.newPassword": "New workspace password",
  "workspace.ready":
    "Your team can join now. If you want to import a local vault, do it before anyone edits the ledger.",
  "workspace.access.owner":
    "Owners can manage members, change settings and back up all records.",
  "workspace.access.compliance":
    "Can review KYC, assess risk and correct transactions.",
  "workspace.access.operator":
    "Can add customers and record transactions after KYC approval.",
  "workspace.inviteHint":
    "Enter a teammate’s email and choose a role. Share the link yourself. Open Dram won’t send an email.",
  "workspace.refresh": "Refresh list",
  "workspace.revoke": "Cancel invitation",
  "workspace.copyFailed": "Select and copy the link manually.",
  "workspace.guide.connect":
    "The owner connects a dedicated Supabase project and sets a password. Import any existing vault before making changes.",
  "workspace.guide.invite":
    "In Team and invites, enter a teammate’s email, choose a role, and create a link. Send it privately to that person.",
  "workspace.guide.join":
    "Open the link in Open Dram or choose Join with a link, paste it and set a password.",
  "workspace.error.OWNER_NOT_FOUND":
    "Enter the email of an active workspace owner.",
  "workspace.error.WORKSPACE_SETUP_REQUIRED":
    "Set up this project first, or check the project ID.",
  "workspace.error.MIGRATION_CHECK_FAILED":
    "Couldn’t read the migration history. Check the project ID and the token’s Migrations permission.",
  "workspace.error.MIGRATION_FAILED":
    "Couldn’t update the database. Check migration permissions in Supabase.",
  "workspace.error.AUTH_CONFIG_FAILED":
    "Couldn’t update sign-in settings. Check both Auth config and Project settings permissions.",
  "workspace.error.FUNCTION_DEPLOY_FAILED":
    "Couldn’t deploy the workspace functions. Check Edge Function permissions and retry.",
  "workspace.error.BOOTSTRAP_SECRET_FAILED":
    "Couldn’t start setup. Check the token’s Edge function secrets permission.",
  "workspace.error.BOOTSTRAP_FAILED":
    "Setup didn’t finish. Check the owner’s email and try again.",
  "workspace.error.SETUP_EXPIRED":
    "The setup request is no longer valid. Start setup again. Each request is valid for up to five minutes.",
  "workspace.error.INVALID_WORKSPACE_SETTINGS":
    "Enter a workspace name and at least one seat.",
  "workspace.sumsubKeys":
    "Sumsub credentials are stored in the team’s cloud project. Only owners can manage the connection.",
  "help.ai.other": "Grok and other tools",
  "workspace.provider": "Cloud provider",
  "workspace.neon.project": "Neon project ID",
  "workspace.neon.origin": "Neon workspace URL",
  "workspace.neon.token": "Project-scoped Neon API key",
  "workspace.neon.setupHint":
    "Use a dedicated Neon project. Open Dram previews the default branch, then installs the workspace database, private storage, and sign-in function.",
  "workspace.error.NEON_SETUP_FAILED":
    "Open Dram couldn’t finish setting up this Neon project. Check the project key and try again.",
  "workspace.error.NEON_UNSUPPORTED_SCHEMA":
    "This Neon workspace uses a different schema version. Install the corresponding Open Dram build.",
  "workspace.error.INVALID_EMAIL": "Enter a valid email address.",
  "workspace.error.SIGN_IN_REQUIRED": "Sign in to your workspace again.",
  "workspace.error.NEON_INVALID_ORIGIN":
    "Enter the workspace URL shared by your owner.",
  "workspace.error.NEON_STORAGE_UNAVAILABLE":
    "Object Storage is unavailable on this branch. Check the project’s region and API key permissions.",
  "workspace.error.NEON_BUCKET_NOT_PRIVATE":
    "Set the workspace evidence bucket to Private in Neon and try again.",
  "workspace.error.NEON_DATABASE_UNAVAILABLE":
    "Open Dram could not find or connect to the database on the default branch.",
  "workspace.error.NEON_FUNCTION_UNAVAILABLE":
    "The workspace function did not become ready. Check the deployment in Neon and try again.",
  "workspace.error.NEON_WORKSPACE_EXISTS":
    "This project already has a workspace. Sign in or update its setup.",
  "workspace.error.NEON_PROJECT_IN_USE":
    "Choose a dedicated Neon project for Open Dram.",
  "workspace.error.WORKSPACE_AUTH_RATE_LIMIT":
    "Too many sign-in attempts. Try again in a few minutes.",
  "workspace.import": "Import a vault",
  "workspace.imported": "The vault is now available in this workspace.",
  "workspace.backup": "Save a backup",
  "workspace.backedUp": "Backup saved in {path}.",
  "workspace.cancelImport": "Discard staged import",
  "workspace.importCancelled": "Staged import cleared.",
  "workspace.error.IMPORT_REQUIRES_EMPTY_WORKSPACE":
    "Import into a new workspace before making changes.",
  "workspace.error.IMPORT_ALREADY_IN_PROGRESS":
    "Choose the original vault to resume, or discard the staged import.",
  "workspace.error.WORKSPACE_CHANGED":
    "The workspace changed during this request. Refresh and try again.",
  "workspace.ai.hint":
    "Choose records for a local working folder. AI tools can edit narratives and write proposals there. Review the changes here before sharing them with the team. Manage the working folder as a copy of workspace data.",
  "workspace.ai.group": "Record type",
  "workspace.ai.create": "Create working folder ({count})",
  "workspace.ai.review": "Review edits and proposals",
  "workspace.ai.noChanges": "No changes to review.",
  "workspace.ai.before": "Before",
  "workspace.ai.after": "After",
  "workspace.ai.apply": "Apply reviewed changes",
  "workspace.ai.applied": "Applied changes ({count}).",
  "workspace.error.AI_FRONTMATTER_CHANGED":
    "The record fields changed in the working folder. Restore them and edit only the narrative.",
  "workspace.error.AI_FOLDER_REQUIRED":
    "Create a working folder for this workspace first.",
  "workspace.archived": "Archived source vault",
  "workspace.error.INVALID_SETUP_CREDENTIALS":
    "Use the credentials for the selected cloud provider.",
  "workspace.error.INVALID_PASSWORD":
    "Use at least 12 characters, up to 72 bytes.",
  "workspace.error.COMPLIANCE_REQUIRED":
    "This action requires Compliance or Owner access.",
  "workspace.error.OWNER_REQUIRED": "Only an Owner can do this.",
  "workspace.error.CHOOSE_EVIDENCE_FILE":
    "Choose the attachment using the file picker.",
  "workspace.error.FILE_TOO_LARGE": "Workspace attachments can be up to 50 MB.",
  "workspace.error.EVIDENCE_HASH_MISMATCH":
    "An attachment is missing or differs from its original. Check the source and retry.",
  "workspace.error.DEDICATED_PROJECT_REQUIRED":
    "Choose a dedicated Supabase project for Open Dram.",
  "workspace.error.INVALID_PROJECT_KEY":
    "Enter the sb_publishable_ key for this Supabase project. Check the project URL and key in Connect.",
  "workspace.error.NOT_FOUND":
    "Open Dram isn’t set up on this Supabase project. Check the project, or ask an owner to finish setup.",
  "workspace.title": "Team workspace",
  "workspace.description":
    "Work on the same records online. Connect a Supabase project or join your team with an invitation link. Local records stay separate until you import them.",
  "workspace.setupHint":
    "Use a separate Supabase project. Open Dram sets up the database and functions and turns off public sign-up. Only invited people can join.",
  "workspace.manage": "Manage workspace",
  "workspace.create": "Set up a workspace",
  "workspace.join": "Join with a link",
  "workspace.signIn": "Sign in to a workspace",
  "workspace.signIn.to": "Sign in to {name}",
  "workspace.signIn.submit": "Sign in",
  "workspace.signIn.chooseHint": "Choose a workspace saved on this device.",
  "workspace.signIn.locateHint":
    "This device doesn’t know your workspace yet. Open the team page on a device where you’re signed in and choose Copy sign-in link, or ask a teammate for it. You only need it once.",
  "workspace.signIn.manualHint":
    "Enter the details of the project that hosts your workspace.",
  "workspace.signIn.verify": "Is this your team’s workspace?",
  "workspace.signIn.verifyHint":
    "Your email and password will be sent to this address. Continue only if the link came from someone you trust on your team.",
  "workspace.signIn.passwordHint": "Use your workspace email and password.",
  "workspace.signIn.link": "Sign-in link",
  "workspace.signIn.copyLink": "Copy sign-in link",
  "workspace.signIn.badLink":
    "This isn’t an Open Dram sign-in link. Copy the whole link and paste it again.",
  "workspace.signIn.manual": "Enter connection details manually",
  "workspace.signIn.another": "Use another workspace",
  "workspace.signIn.forgotHint":
    "Enter your workspace email. If it’s registered, we’ll send a reset email.",
  "workspace.forgot": "Reset your password",
  "workspace.forgot.link": "Forgot password?",
  "workspace.forgot.submit": "Send reset email",
  "workspace.forgot.otherHint":
    "No email, or can’t open your inbox? Ask an owner for a recovery link. If you own the workspace, you can recover access with a Supabase access token.",
  "workspace.forgot.haveLink": "I have a recovery link",
  "workspace.resetPassword": "Set a new password",
  "workspace.resetEmail.title": "Check your email",
  "workspace.resetEmail.hint":
    "If {email} is registered, we’ve sent a reset email. Within one hour, enter its code here or open its link on this computer.",
  "workspace.resetEmail.label": "Code or link from the email",
  "workspace.resetEmail.wait": "Resend in {seconds}s",
  "workspace.resetEmail.resend": "Resend email",
  "workspace.resetEmail.resent": "Check your inbox for the latest email.",
  "workspace.resetMode": "Password reset emails",
  "workspace.resetMode.hint":
    "Choose what members receive when they use Forgot password. This changes the reset email in your Supabase project.",
  "workspace.resetMode.code": "Email a code",
  "workspace.resetMode.code.hint":
    "Members type a one-time code into Open Dram. Needs custom SMTP set up in the Supabase project.",
  "workspace.resetMode.link": "Email a link",
  "workspace.resetMode.link.hint":
    "Members open the link on their computer or paste it into Open Dram. Works with Supabase’s built-in mailer and restores Supabase’s standard reset email.",
  "workspace.resetMode.apply": "Apply",
  "workspace.resetMode.code.applied": "Reset emails now contain a code.",
  "workspace.resetMode.link.applied": "Reset emails now contain a link.",
  "workspace.resetPassword.submit": "Update password and sign in",
  "workspace.confirmPassword": "Confirm new password",
  "workspace.error.PASSWORD_MISMATCH": "The passwords don’t match. Try again.",
  "workspace.error.RESET_LINK_INVALID":
    "This reset link is incomplete, expired or already used, or it belongs to another request. Go back and send a new one.",
  "workspace.error.RESET_CODE_INVALID":
    "That code is invalid or expired. Check the latest email or request a new one.",
  "workspace.error.RESET_ENTRY_INVALID":
    "Enter the code from the email, or paste its whole link.",
  "workspace.error.RESET_CODES_NEED_SMTP":
    "Email codes need custom SMTP. Set it up in this Supabase project, then try again.",
  "workspace.error.RESET_CODES_UNAVAILABLE":
    "Supabase kept its own reset email, so codes can’t be turned on for this project yet. Check that custom SMTP is enabled.",
  "workspace.error.RESET_EMAIL_LIMIT":
    "Too many reset emails were requested. Try again later, or ask an owner for a recovery link.",
  "workspace.error.RESET_EMAIL_UNAVAILABLE":
    "This project couldn’t send the email. Ask an owner for a recovery link. Owners can set up custom SMTP in Supabase so reset emails reach the whole team.",
  "workspace.forget": "Forget this workspace",
  "workspace.forgetTitle": "Forget “{name}” on this device?",
  "workspace.forgetHint":
    "The saved address, email and sign-in will be removed from this device. The workspace and its records stay as they are. To sign in here again, you’ll need a sign-in link.",
  "workspace.signOut": "Sign out",
  "workspace.upgrade": "Update project setup",
  "workspace.upgraded": "Workspace project updated.",
  "workspace.recover": "Recover owner access",
  "workspace.open": "Open",
  "workspace.link": "Invitation or recovery link",
  "workspace.project": "Project URL or ID",
  "workspace.publishableKey": "Publishable key",
  "workspace.token": "Scoped personal access token (PAT)",
  "workspace.email": "Email",
  "workspace.name": "Workspace name",
  "workspace.seats": "Team size",
  "workspace.password": "Password",
  "workspace.failed":
    "Open Dram couldn’t complete the workspace request. Check the project and try again.",
  "workspace.role": "Role",
  "workspace.role.owner": "Owner",
  "workspace.role.compliance": "Compliance",
  "workspace.role.operator": "Operator",
  "workspace.saveSeats": "Save seat limit",
  "workspace.reset": "Create recovery link",
  "workspace.remove": "Remove access",
  "workspace.pending": "Invitation pending",
  "workspace.invite": "Create invite link",
  "workspace.share": "Share this one-time link privately with {email}.",
  "workspace.error.WORKSPACE_UNREACHABLE":
    "The project is unreachable. Check your connection and whether the project is active.",
  "workspace.error.LAST_OWNER":
    "The last owner must keep access. Assign another owner first.",
  "workspace.error.SEAT_LIMIT_REACHED":
    "All seats are in use. Increase the limit below or cancel an unused invitation.",
  "workspace.error.SEATS_OCCUPIED":
    "The limit must cover active members and pending invitations.",
  "workspace.error.INVITE_PENDING":
    "This address already has an invitation. To replace a lost link, cancel the pending invitation first.",
  "workspace.error.INVITE_INVALID":
    "This invitation is unavailable. Ask an owner for a new link.",
  "workspace.error.MEMBER_EXISTS": "This email already has access.",
  "workspace.error.MEMBERSHIP_REQUIRED":
    "This account no longer has access to the workspace.",
  "workspace.error.WORKSPACE_AUTH_FAILED":
    "That didn’t work. Check your email and password. If you used an invitation, ask for a new link.",
  "workspace.error.WORKSPACE_EXISTS":
    "This project already has a workspace. Sign in or update its setup.",
  "shortcuts.title": "Keyboard shortcuts",
  "shortcuts.hint":
    "Click a shortcut, then press Command (Mac) or Ctrl (Windows) with a letter, number, or comma. Add Shift if needed. Changes save automatically.",
  "shortcuts.newRecord": "New record on current page",
  "shortcuts.openVault": "Open vault",
  "shortcuts.closeVault": "Close vault",
  "shortcuts.edit": "Edit shortcut",
  "shortcuts.clear": "Clear",
  "shortcuts.recording": "Press shortcut…",
  "shortcuts.unassigned": "Not assigned",
  "shortcuts.saved": "Shortcut saved.",
  "shortcuts.saveError": "Could not save the shortcut. Please try again.",
  "shortcuts.invalid":
    "Use Command on Mac or Ctrl on Windows with a letter, number, or comma. Shift is optional.",
  "shortcuts.reserved":
    "This shortcut is reserved for standard system actions.",
  "shortcuts.conflict": "Already used by:",
  "shortcuts.cancelHint": "Press Escape to cancel.",
  "shortcuts.platformHint": "Command on Mac · Ctrl on Windows",
  "shortcuts.reset": "Reset defaults",
  "desktop.createAnother": "Create another after saving",
  "desktop.created": "{name} created",

  "desktop.workspace": "Workspace",
  "desktop.details": "Record details",
  "desktop.expand": "Open full view",
  "desktop.unsavedTitle": "Discard unsaved changes?",
  "desktop.unsavedBody":
    "Your changes have not been saved. Go back to keep editing, or discard them to continue.",
  "desktop.discard": "Discard changes",
  "desktop.identityDetails": "Identity & contact details",
  "desktop.complianceDetails": "Compliance & risk",
  "desktop.themeHint":
    "Choose light or dark, or follow your device. Your preference is saved automatically.",
  "desktop.overviewHint": "Your local workspace, at a glance.",
  "desktop.recordCount": "{count} records",
  "desktop.allUsers": "All customers",

  "app.name": "Open Dram",
  "app.offline": "Offline",
  "app.local": "Local vault",
  "app.signInAgain": "Sign in again",
  "app.signedInAs": "Signed in as {email}",
  "app.free": "Free",

  "nav.dashboard": "Dashboard",
  "nav.subjects": "Customers",
  "nav.wallets": "Wallets",
  "nav.transactions": "Transactions",
  "nav.cases": "Cases",
  "nav.exports": "Exports",
  "nav.settings": "Settings",
  "nav.help": "Help",
  "settings.help.description":
    "Product tour, guides, data model, regulation links and app details.",
  "settings.help.open": "Open Help",

  "common.new": "New",
  "common.save": "Save",
  "common.edit": "Edit",
  "common.cancel": "Cancel",
  "common.close": "Close",
  "common.back": "Back",
  "common.next": "Next",
  "common.done": "Done",
  "common.search": "Search",
  "common.searchPlaceholder": "Search customers, wallets, transactions…",
  "common.palette": "Command palette",
  "common.loading": "Loading…",
  "common.noResults": "Nothing found.",
  "common.fix": "Fix",
  "common.remove": "Remove",
  "common.attach": "Attach",
  "common.detach": "Detach",
  "common.reveal": "Show in folder",
  "common.open": "Open",
  "common.status": "Status",
  "common.risk": "Risk",
  "common.kind": "Kind",
  "common.created": "Created",
  "common.updated": "Updated",
  "common.notes": "Notes",
  "common.all": "All",
  "common.optional": "optional",
  "common.required": "This field is required.",
  "common.copy": "Copy",
  "common.copied": "Copied",
  "common.errorTitle": "There is a problem",
  "common.retry": "Try again",
  "common.reason": "Reason",
  "common.confirm": "Confirm",
  "common.yes": "Yes",
  "common.no": "No",

  "firstRun.language": "Choose your language",
  "firstRun.languageHint": "You can change it later in Settings.",
  "firstRun.telemetryNotice":
    "Open Dram sends anonymous usage and error reports without your records. You can turn this off in Settings → Privacy.",
  "firstRun.signIn.title": "Sign in to Open Dram",
  "firstRun.signIn.body":
    "The app is free. An account keeps your plan and lets you upgrade later. Your ledger stays in a folder on this computer.",
  "firstRun.signIn.button": "Sign in",
  "firstRun.signUp.button": "Create account",
  "firstRun.signIn.dev": "Developer sign-in (no identity provider configured)",
  "firstRun.signIn.working": "Waiting for the sign-in window…",
  "firstRun.signIn.error": "Sign-in did not complete: {error}",
  "firstRun.vault.title": "Work on this computer",
  "firstRun.vault.body":
    "A local vault keeps your records in a folder on this computer. You can work offline.",
  "firstRun.vault.create": "Create a new vault",
  "firstRun.vault.open": "Open an existing vault folder",
  "firstRun.vault.recent": "Recent",
  "firstRun.org.title": "Name your desk",
  "firstRun.org.name": "Display name",
  "firstRun.org.legal": "Legal name",
  "firstRun.org.folder": "Folder name",
  "firstRun.org.where": "Location",
  "firstRun.org.choose": "Choose…",
  "firstRun.org.timezone": "Timezone",
  "firstRun.org.jurisdiction": "Jurisdiction pack",
  "firstRun.org.seed":
    "Install the sample desk (3 customers, 4 wallets, 8 trades, 2 drafts) so the tour has something to show",
  "firstRun.org.createButton": "Create vault",
  "firstRun.account.title": "Create your local account",
  "firstRun.account.hint":
    "You are recorded as the Operator on the transactions you enter in this vault.",
  "firstRun.account.firstName": "First name",
  "firstRun.account.lastName": "Last name",
  "firstRun.account.role": "Role",
  "firstRun.creating": "Creating…",

  "dashboard.title": "Dashboard",
  "dashboard.subjects": "Customers",
  "dashboard.incompleteKyc": "Incomplete KYC",
  "dashboard.txThisMonth": "Transactions this month",
  "dashboard.unlinkedWallets": "Wallets with no owner",
  "dashboard.drafts": "Drafts",
  "dashboard.openCases": "Open cases",
  "dashboard.recent": "Recent activity",
  "dashboard.addTx": "Add transaction",
  "dashboard.newSubject": "New customer",
  "dashboard.empty": "No activity yet. Add your first customer or transaction.",
  "dashboard.chainBroken":
    "The transaction chain is broken at {id}. Files were edited outside the app. Posting still works, but verify the folder.",

  "subjects.title": "Customers",
  "subjects.description":
    "Find a person or company and check their verification status.",
  "subjects.empty": "No customers yet. Add the first person or company.",
  "subjects.new": "New customer",
  "subjects.col.name": "Name",
  "subjects.col.kyc": "KYC",
  "subjects.col.wallets": "Wallets",
  "subjects.col.txs": "Txs",
  "subjects.col.files": "Files",
  "subjects.tab.overview": "Overview",
  "subjects.tab.files": "KYC files",
  "subjects.tab.wallets": "Wallets",
  "subjects.tab.transactions": "Transactions",
  "subjects.tab.notes": "Notes",
  "subjects.files.drop": "Drop documents here or",
  "subjects.files.pick": "pick files",
  "subjects.files.empty": "No documents attached.",
  "subjects.files.kind": "Document kind",
  "subjects.wallets.empty": "No wallets attached.",
  "subjects.wallets.attach": "Attach wallet",
  "subjects.wallets.createInline": "Create new wallet",
  "subjects.closeSubject": "Close customer",
  "subjects.closeConfirm":
    "Close this customer? It stays in the ledger with status closed.",
  "subjects.notesHint":
    "Free text: source of funds, comments. AI tools may edit this section.",
  "subjects.otherFields": "Other fields",
  "subjects.form.kind": "Kind",
  "subjects.form.displayName": "Display name",
  "subjects.form.legalName": "Legal name",
  "subjects.form.firstName": "First name",
  "subjects.form.lastName": "Last name",
  "subjects.form.patronymic": "Middle name",
  "subjects.form.patronymicHint":
    "If your documents include a name derived from your father’s name, enter it here.",
  "subjects.form.dob": "Date of birth",
  "subjects.form.nationality": "Nationality",
  "subjects.form.residency": "Residency",
  "subjects.form.docType": "Document type",
  "subjects.form.docNumber": "Document number",
  "subjects.form.docCountry": "Document country",
  "subjects.form.docExpires": "Document expires",
  "subjects.form.email": "Email",
  "subjects.form.phone": "Phone",
  "subjects.form.address": "Address",
  "subjects.form.taxId": "Tax ID",
  "subjects.form.registrationNumber": "Registration number",
  "subjects.form.risk": "Risk",
  "subjects.form.kycLevel": "KYC level",
  "subjects.form.kycStatus": "KYC status",
  "subjects.form.status": "Status",
  "subjects.form.expiresAt": "KYC review due",

  "wallets.title": "Wallets",
  "wallets.description":
    "Your organization's own wallets are kept apart from customer wallets. A customer's wallets also sit on that customer's page.",
  "wallets.new": "New wallet",
  "wallets.col.address": "Address",
  "wallets.col.chain": "Chain",
  "wallets.col.label": "Label",
  "wallets.col.subjects": "Customers",
  "wallets.col.screening": "Screening",
  "wallets.unscreened": "Unscreened",
  "wallets.tab.subjects": "Customers",
  "wallets.subjects.empty": "This wallet is not linked to a customer yet.",
  "wallets.subjects.attach": "Attach customer",
  "wallets.form.chain": "Chain",
  "wallets.form.network": "Network",
  "wallets.form.address": "Address",
  "wallets.form.addressHint":
    "Stored exactly as typed. Same address on two chains = two wallets.",
  "wallets.form.label": "Label",
  "wallets.form.addressType": "Address type",
  "wallets.shared": "Shared",
  "wallets.search": "Search by address, label or customer",
  "wallets.owner.organization": "Organization",
  "wallets.owner.customer": "Customers",
  "wallets.owner.unassigned": "No owner",
  "wallets.owner.organization.one": "Organization wallet",
  "wallets.owner.customer.one": "Customer wallet",
  "wallets.owner.unassigned.one": "No owner yet",
  "wallets.owner.organization.hint":
    "Treasury, desk and settlement addresses your organization controls.",
  "wallets.owner.customer.hint":
    "Wallets that belong to customers. Each is also listed on its customer's page.",
  "wallets.owner.unassigned.hint":
    "Nobody owns these yet. Attach each to a customer or mark it as an organization wallet.",
  "wallets.owner.organization.empty":
    "No organization wallets yet. Add the addresses your organization uses.",
  "wallets.owner.customer.empty":
    "No customer wallets yet. Add one here or on a customer's page.",
  "wallets.owner.unassigned.empty": "Every wallet has an owner.",
  "wallets.form.owner": "Whose wallet is this?",
  "wallets.form.ownerOrganizationHint":
    "Your organization's own address. It is never attached to a customer.",
  "wallets.form.ownerCustomerHint":
    "A customer's address. It is listed on that customer's page.",
  "wallets.form.ownerLocked":
    "This wallet is attached to a customer. Detach it first to make it an organization wallet.",
  "wallets.form.customer": "Customer",
  "wallets.form.customerHint":
    "The wallet is attached to this customer as owner.",
  "wallets.form.customerLater": "Choose later",
  "wallets.markOrganization": "Mark as organization wallet",
  "tx.form.walletsOther": "Other wallets",
  "subjects.search": "Search by name, document, phone or wallet address",
  "tx.search": "Search by hash, asset, customer or note",
  "tx.filter.from": "From",
  "tx.filter.to": "To",
  "tx.filter.clearDates": "Clear dates",
  "tx.form.startedAt": "Start date (optional)",
  "tx.form.endedAt": "End date (optional)",
  "tx.form.periodHint":
    "Fill in when the deal took more than one step: when it began and when it was completed.",
  "tx.form.periodOrder": "The end date cannot be before the start date.",
  "tx.detail.period": "Start → end",
  "update.required":
    "This ledger was saved by a newer version of Open Dram. Update the app to open it.",
  "update.downloading": "Downloading update {version}… {percent}%",
  "update.ready": "Update {version} is ready.",
  "update.install": "Restart and install",
  "update.failed": "The update could not be downloaded automatically.",
  "update.download": "Download from the website",

  "tx.title": "Transactions",
  "tx.description":
    "Posted rows are append-only and hash-chained. Corrections create a new row.",
  "tx.empty": "No transactions yet. Book the first trade.",
  "tx.new": "New transaction",
  "tx.col.booked": "Booked",
  "tx.col.direction": "Direction",
  "tx.col.asset": "Asset",
  "tx.col.qty": "Qty",
  "tx.col.price": "Price",
  "tx.col.notional": "Notional",
  "tx.col.subject": "Customer",
  "tx.col.settlement": "Settlement",
  "tx.col.fee": "Fee",
  "tx.col.wallets": "Wallets",
  "tx.drafts": "Drafts",
  "tx.form.bookedAt": "Date and time",
  "tx.form.direction": "Direction",
  "tx.form.kind": "Kind",
  "tx.form.asset": "Asset",
  "tx.form.qty": "Quantity",
  "tx.form.price": "Price",
  "tx.form.quoteCcy": "Quote currency",
  "tx.form.notional": "Notional",
  "tx.form.notionalHint":
    "Computed from quantity × price unless you override it.",
  "tx.form.assetOut": "Asset out",
  "tx.form.qtyOut": "Quantity out",
  "tx.form.fee": "Fee",
  "tx.form.provided": "Money received",
  "tx.form.disbursed": "Money disbursed",
  "tx.form.feeBlock": "Service fee",
  "tx.form.amount": "Amount",
  "tx.form.decimals": "Decimals",
  "tx.form.rail": "Rail",
  "tx.form.railRef": "Rail reference",
  "tx.form.accountRef": "Account reference",
  "tx.form.fxRate": "FX rate",
  "tx.form.fxSource": "FX source",
  "tx.form.sourceOfFunds": "Source of funds",
  "tx.form.feeType": "Fee type",
  "tx.form.feeSide": "Fee side",
  "tx.form.feeIncluded": "Included in the amount received",
  "tx.form.vat": "VAT applies",
  "tx.form.vatRate": "VAT rate (bps)",
  "tx.form.vatAmount": "VAT amount",
  "tx.form.feeQuote": "Quote id",
  "tx.form.settlement": "Settlement",
  "tx.form.serviceType": "Service type",
  "tx.form.venue": "Venue",
  "tx.form.onChain": "On-chain",
  "tx.form.txRef": "Tx hash or reference",
  "tx.form.primarySubject": "Primary customer",
  "tx.form.primarySubjectHint": "Required unless kind is internal.",
  "tx.form.counterparty": "Counterparty customer",
  "tx.form.fromWallet": "From wallet",
  "tx.form.toWallet": "To wallet",
  "tx.form.note": "Note",
  "tx.form.saveDraft": "Save draft",
  "tx.form.post": "Post",
  "tx.form.postHint":
    "Posting validates, links customer and wallets, and adds the row to the hash chain.",
  "tx.form.pickSubject": "Pick a customer…",
  "tx.form.pickWallet": "Pick a wallet…",
  "tx.form.none": "None",
  "tx.detail.void": "Void",
  "tx.detail.adjust": "Adjust",
  "tx.detail.voidTitle": "Void this transaction?",
  "tx.detail.voidBody":
    "A reversing row is added. The original stays in the ledger.",
  "tx.detail.adjustTitle": "Adjust transaction",
  "tx.detail.adjustBody":
    "The corrected values are written as a new adjustment row pointing at this one.",
  "tx.detail.replaced": "Replaced by {id}",
  "tx.detail.replaces": "Replaces {id}",
  "tx.detail.hash": "Hash",
  "tx.detail.prevHash": "Previous hash",
  "tx.detail.draft": "Draft — not yet posted",
  "tx.detail.deleteDraft": "Delete draft",
  "tx.detail.editDraft": "Edit draft",
  "tx.detail.attachSubject": "Attach a customer",
  "tx.detail.attachWallet": "Attach a wallet",
  "tx.status.draft": "Draft",
  "tx.status.posted": "Posted",
  "tx.status.void": "Void",
  "tx.status.adjustment": "Adjustment",

  "cases.title": "Cases",
  "cases.description":
    "Rejected KYC checks and transactions that fail screening open a case here automatically. You can also open one by hand.",
  "cases.empty": "No cases. Open one when something needs review.",
  "cases.new": "New case",
  "cases.form.title": "Title",
  "cases.form.kind": "Kind",
  "cases.form.status": "Status",
  "cases.form.subject": "Customer",
  "cases.form.wallet": "Wallet",
  "cases.form.tx": "Transaction",
  "cases.openFor": "Open cases ({count})",
  "cases.col.title": "Title",
  "cases.col.opened": "Opened",

  "exports.title": "Exports",
  "exports.description":
    "Choose a date range and save a report as XLSX, PDF or Markdown.",
  "exports.from": "From",
  "exports.to": "To",
  "exports.scope": "Scope",
  "exports.scope.all": "Whole vault",
  "exports.scope.subject": "One customer",
  "exports.includeSeed": "Include sample desk rows",
  "exports.xlsx": "Export XLSX",
  "exports.pdf": "Export PDF summary",
  "exports.md": "Export Markdown pack",
  "exports.done": "Saved to {path}",
  "exports.rows":
    "{subjects} customers · {wallets} wallets · {transactions} transactions · {links} links",
  "exports.folder": "Open exports folder",

  "settings.title": "Settings",
  "settings.general": "General",
  "settings.group.personal": "Personal",
  "settings.compliance": "Compliance",
  "settings.vault.short": "Vault",
  "settings.org": "Organization",
  "settings.org.displayName": "Display name",
  "settings.org.legalName": "Legal name",
  "settings.org.locale": "Language",
  "settings.org.timezone": "Timezone",
  "settings.naming": "Naming",
  "settings.naming.subject": "Customer",
  "settings.naming.subjects": "Customers",
  "settings.naming.wallet": "Wallet",
  "settings.naming.wallets": "Wallets",
  "settings.naming.transaction": "Transaction",
  "settings.naming.transactions": "Transactions",
  "settings.naming.case": "Case",
  "settings.naming.cases": "Cases",
  "settings.naming.kyc": "KYC",
  "settings.naming.hint":
    "Rename what the app calls things. The file format does not change.",
  "settings.jurisdiction": "Jurisdiction",
  "settings.jurisdiction.hint":
    "Switching packs never rewrites history. Old rows keep unknown keys.",
  "settings.jurisdiction.switch": "Switch pack",
  "settings.jurisdiction.revealPack": "Open config/pack.yaml",
  "settings.jurisdiction.fields": "Customize fields",
  "settings.jurisdiction.show": "Show",
  "settings.jurisdiction.required": "Required",
  "settings.jurisdiction.exports": "Export profile",
  "settings.jurisdiction.customize": "Customize requirements",
  "settings.jurisdiction.customizeHint":
    "Choose which fields to show and require, and add fields of your own. This applies only to the Custom pack.",
  "settings.pack.title": "Custom requirements",
  "settings.pack.builtin": "Built-in fields",
  "settings.pack.custom": "Your fields",
  "settings.pack.alwaysRequired": "Always required",
  "settings.pack.addField": "Add a field",
  "settings.pack.remove": "Remove",
  "settings.pack.removeHint":
    "Removing a field leaves existing values in the records. They stay until you change them.",
  "settings.pack.labelHy": "Armenian label",
  "settings.pack.labelRu": "Russian label",
  "settings.pack.labelEn": "English label",
  "settings.pack.appliesTo": "Applies to",
  "settings.pack.type": "Type",
  "settings.pack.type.string": "Text",
  "settings.pack.type.decimal": "Number",
  "settings.pack.type.date": "Date",
  "settings.pack.type.boolean": "Yes / No",
  "settings.pack.type.enum": "Dropdown",
  "settings.pack.options": "Options",
  "settings.pack.optionsHint": "One option per line",
  "settings.pack.advanced": "Advanced",
  "settings.pack.key": "Key",
  "settings.pack.keyHint": "Used in the file. Letters and numbers only.",
  "settings.pack.empty": "No extra fields yet.",
  "settings.appearance": "Appearance",
  "settings.theme.system": "Follow system",
  "settings.theme.light": "Light",
  "settings.theme.dark": "Dark",
  "settings.vault": "Vault location",
  "settings.vault.reveal": "Show in folder",
  "settings.vault.close": "Close vault",
  "settings.vault.switch": "Open another vault",
  "settings.account": "Account",
  "settings.account.guest": "Guest",
  "settings.account.registered": "Registered account",
  "settings.account.guestHint":
    "Use the app without an account. To create one, set up a workspace in your own Supabase project. Your local vault stays on this computer.",
  "settings.account.guestHintNeon":
    "Use the app without an account. To create one, set up a workspace in your own Supabase or Neon project. Your local vault stays on this computer.",
  "auth.returningUser":
    "You have used an account on this computer. Sign in to reconnect, or continue using your local vault without signing in.",
  "auth.continueWithoutAccount": "Continue without signing in",
  "settings.account.signOut": "Sign out",
  "settings.account.signOutHint":
    "The vault stays on this computer. Sign in again to use hosted features later.",
  "settings.encryption": "Encryption",
  "settings.encryption.body":
    "Optional vault passphrase arrives in a later release.",
  "settings.privacy": "Privacy",
  "settings.privacy.telemetry": "Share anonymous usage and error reports",
  "settings.privacy.hint":
    "Helps fix crashes and decide what to build next. Reports include the app version, system, language, which functions were used, error codes and setup steps. They never include your records, names, addresses, amounts, file paths or error text.",
  "settings.privacy.off":
    "Turning this off also deletes reports that have not been sent yet.",
  "settings.privacy.learnMore": "What is sent",

  "help.title": "Help",
  "help.tour": "Show product tour",
  "help.dataModel": "Data model",
  "help.ai": "Use with AI tools",
  "help.regulation": "Regulation reference",
  "help.regulation.body":
    "Official links for the Law on Crypto-Assets and CBA regulations. This application does not send data to the Central Bank.",
  "help.about": "About",
  "help.removeSeed": "Remove sample desk",
  "help.removeSeedConfirm":
    "Remove the sample desk? Only rows marked as sample are deleted. Your own rows are untouched.",
  "help.seedRemoved": "Sample desk removed.",
  "help.installSeed": "Install sample desk",
  "help.ai.body1":
    "The application is locked. Do not point an agent at the installed app.",
  "help.ai.body2":
    "Point the agent at the vault folder. AGENTS.md, CLAUDE.md and the local skill load automatically in Claude Code, Codex, Cursor, Copilot, Gemini CLI and Grok.",
  "help.ai.allowed":
    "Allowed: create or update customer narrative (Markdown body), propose new records via a file under proposals/.",
  "help.ai.forbidden":
    "Forbidden: rewriting hash / prevHash, deleting audit/, editing .index/, editing the app install.",
  "help.ai.openHelp": "Open HELP/USING-WITH-AI.md",
  "help.ai.openSkill": "Open skill",
  "help.ai.applyProposal": "Apply",
  "help.ai.dismissProposal": "Dismiss",
  "help.ai.proposals": "Pending proposals",
  "help.ai.proposalsEmpty": "No files in proposals/.",
  "help.ai.proposalsHint":
    "An agent writes a JSON file under proposals/. Apply it here; the file then moves to proposals/applied/.",
  "help.ai.applied": "Proposal applied.",
  "help.ai.dismissed": "Proposal dismissed.",
  "help.ai.invalidProposal": "Invalid proposal",
  "help.about.engine": "Engine",
  "help.about.schema": "Vault format",
  "help.about.electron": "Electron",
  "help.about.app": "App version",
  "help.about.update": "Check for updates",
  "help.about.updateReady": "Update {version} ready — restart to install",
  "help.about.updateNone": "You are up to date.",

  "auth.expired":
    "Your session ended. The vault keeps working; sign in again to use hosted features.",
  "auth.offline":
    "Offline. The vault keeps working; hosted features resume when you are back online.",

  "comingSoon.title": "Coming soon",
  "comingSoon.body":
    "Hosted plans, seats and vendor checks are on the way. Everything you use today stays free.",
  "comingSoon.notify": "Let me know when this is ready",

  "attach.title": "Attach",
  "attach.subjectToWallet": "Attach a customer to this wallet",
  "attach.walletToSubject": "Attach a wallet to this customer",
  "attach.subjectToTx": "Attach a customer to this transaction",
  "attach.walletToTx": "Attach a wallet to this transaction",
  "attach.role": "Role",
  "attach.side": "Side",
  "attach.search": "Type to search…",

  "palette.goto": "Go to",
  "palette.actions": "Actions",
  "palette.recent": "Results",

  "tour.step1.title": "Your current ledger",
  "tour.step1.body":
    "Check which ledger is open and switch between local vaults here.",
  "tour.step2.title": "Customers",
  "tour.step2.body":
    "Find the people and companies you serve and check their KYC status.",
  "tour.step3.title": "A sample person",
  "tour.step3.body": "Files and wallets sit in tabs on the customer.",
  "tour.step4.title": "Attach a second wallet",
  "tour.step4.body": "One person can control many addresses.",
  "tour.step5.title": "Transactions",
  "tour.step5.body": "Filter the ledger by that person.",
  "tour.step6.title": "One transaction",
  "tour.step6.body":
    "Review the customer, sending wallet and receiving wallet for a transaction.",
  "tour.step7.title": "Exports",
  "tour.step7.body": "XLSX, PDF and Markdown packs into exports/.",
  "tour.step8.title": "Use with AI tools",
  "tour.step8.body":
    "How Claude, Codex or Grok may read and propose edits to vault files.",
  "tour.step9.title": "Work with your team",
  "tour.step9.body":
    "Connect Supabase here, or use the link your teammate shared. Owners can invite people and manage access here.",
  "tour.next": "Next",
  "tour.prev": "Back",
  "tour.done": "Done",
  "tour.progress": "{current} of {total}",

  "auth.err.NOT_CONFIGURED":
    "Sign-in is not configured in this build of Open Dram.",
  "auth.err.REFRESH_EXPIRED": "Your sign-in expired. Sign in again.",
  "auth.err.STATE_MISMATCH": "Sign-in could not be verified. Try again.",

  "dialog.pickCreate": "Choose where to create the vault",
  "dialog.pickOpen": "Open a vault folder",
  "dialog.createHere": "Create here",
  "dialog.attach": "Attach documents",

  "help.regulation.law": "Law on Crypto-Assets (HO-159-N) — arlis.am",
  "help.regulation.amendments":
    "Amendments HO-515-N (transitional List) — arlis.am",
  "help.regulation.package": "CBA package: Regulations 7/01, 7/02, 7/04, 7/05",
  "help.regulation.r701":
    "Regulation 7/01 — registration and licensing of CASPs",
  "help.regulation.r702": "Regulation 7/02 — minimum total capital",
  "help.regulation.decision12":
    "Board Decision 12-N — transaction records (transitional period)",
  "help.regulation.statement": "CBA statement on the transitional period",
  "help.regulation.aml": "AML/CFT Law (English PDF)",
  "help.ai.claudeHint": "# read AGENTS.md first",
  "help.ai.grokOpen": "Open the vault folder as the workspace.",
  "help.ai.grokAvoid": "Do not open the app install directory.",
  "help.dataModel.hint":
    "Disk keys stay stable (for example taxId). Only labels, visibility and required flags change. Unknown country fields live under extras.",
  "help.about.api": "API",
  "help.about.node": "Node",
  "help.about.chrome": "Chrome",
  "help.about.dev": "dev",

  "tx.form.vatShort": "VAT",
  "tx.form.noteSourcing": "Liquidity for client order #{no}",
  "tx.form.noteDelivery": "Delivery for client order #{no}",

  "engine.crashed":
    "The engine restarted. If this keeps happening, close and reopen the vault.",
  "desktop.back": "Back",
  "desktop.forward": "Forward",
  "switcher.label": "Switch vault or workspace",
  "switcher.local": "On this computer",
  "switcher.vaults": "Vaults on this computer",
  "switcher.workspaces": "Team workspaces",
  "switcher.openFolder": "Open a vault folder…",
  "switcher.start": "All vaults and workspaces",
  "firstRun.recentWorkspace": "Team workspace",
  "setup.resume.title": "Finish setting up “{name}”",
  "setup.resume.connect":
    "Your team details and project are saved. Paste a Supabase access token to continue.",
  "setup.resume.activate":
    "Your project is connected. Set your owner password to open the workspace.",
  "setup.resume.continue": "Continue setup",
  "setup.resume.discard": "Discard",
  "workspace.resumeExpired":
    "That activation link expired or was already used. Paste your access token again to get a new one. Your team and project details are kept.",
  "vault.delete.action": "Delete vault…",
  "vault.delete.title": "Delete “{name}”?",
  "vault.delete.body":
    "The vault folder moves to the Trash. You can restore it from there until the Trash is emptied.",
  "vault.delete.bodyUpload":
    "Open Dram first uploads this vault to the team workspace “{workspace}”, then moves the folder to the Trash. If the upload can’t finish, nothing is deleted.",
  "vault.delete.bodyArchived":
    "This vault was already uploaded to a team workspace, so changes made since then can’t be uploaded. The folder moves to the Trash, where you can restore it.",
  "vault.delete.open": "This vault is open now. It will be closed first.",
  "vault.delete.confirm": "Delete vault",
  "vault.delete.confirmUpload": "Upload and delete",
  "vault.delete.uploading": "Uploading…",
  "vault.delete.deleting": "Deleting…",
  "vault.delete.done": "“{name}” moved to the Trash.",
  "vault.delete.doneUpload":
    "“{name}” was uploaded to {workspace} and moved to the Trash.",
  "vault.delete.blocked":
    "“{name}” has changes the team workspace can’t accept because the team already has newer records. Nothing was deleted. Back up the folder or keep it.",
  "vault.delete.signIn":
    "Sign in to “{workspace}” on this computer first so the vault can be uploaded. Nothing was deleted.",
  ...kycEn,
  ...opsEn,
  ...dealEn,
  ...aiEn,
  "deeplink.opened": "Opened vault from link.",
} as const;

export type MessageKey = keyof typeof en;
