# Fly Masters student journey — Release 1 design (single source)

47 screens + design system. Open any *.dc.html in a browser. Order and titles: canvas.json "order".
This folder is the ONE design source. The Claude design canvas and the mockups zip are copies of it.
Screenshots of the running app are progress checks, never a design.

## Rules
- Use only what DesignSystem.dc.html shows (colours, type, buttons, chips, icons).
- One orange primary action per screen.
- App has 4 tabs: Home, Matches, Chat, Me. Documents, Applications, branch and account live under Me.
- One screen per job. States (error, empty, saved, finished) live inside a screen, never as a copy of it.
- Sign-in is WhatsApp code only, same flow for new and returning students: no password, no separate sign-up or reset screens.
- 5 stages: Profile, Shortlist, Apply, Offer, Visa (coming soon). 48px targets. ₹ lakhs.
- AI labels: "From our university catalogue" / "From Fly Masters FAQs".
- Sample data only. [₹ fee]/[count]/[client] = real value or client figure; hide when missing. No parent access in R1.

## Screens
0. Design system: DesignSystem
1. Public website: Landing, CountryGuide, ServiceDetail, PublicUniversities, PublicChat, Travel (client to confirm), PublicInfo (privacy | terms), PublicDelete, NotFound
2. Get started: ReferralLanding, SignIn, Otp, AboutYou, Welcome, Studies, Summary, VerifyEmail (from Home banner)
3. Home tab: Main (next step + counselor + this week + study costs + recommended; search + bell in header), Waiting, Notifications, Journey, SearchAll
4. Matches tab: Matches, Search (+filter sheet), University (Overview tab), UniversityDetails (Costs & intake tab, same header), Program, MyList, ConsentList
5. Chat tab: Chat (phone icon = request a call), ChatCatalogue, CallRequested
6. Me → Documents: Documents (every country + country-only sections, "Already with us"), Upload, DocRejected, DocsLocked
7. Me → Applications: Applications (In progress + Finished sections), Application, Offer
8. Me: Me, EditProfile, BranchPicker (change branch), DeleteAccount, DeleteDone
9. States: Offline, LoadError

## Navigation
Public → Sign in (WhatsApp) → Code → About you → Goals → Studies → Check → Home
Referral link → Sign in (partner kept on the file)
Home: next-step card → Matches/Documents; search icon → SearchAll; bell → Notifications; email banner → VerifyEmail
Matches → University (tabs) → Program → Save → My list → Consent → Applications
Chat: phone icon → CallRequested
Me → Journey, Documents (→ Upload / Fix), Applications (→ Timeline → Offer), Edit profile, Change branch, Privacy, Delete account
