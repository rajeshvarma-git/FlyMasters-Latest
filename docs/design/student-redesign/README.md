# Fly Masters student journey — Release 1 design (single source)

52 screens (390x844 phone frames; DesignSystem is 390x1180) + design system. Open any *.dc.html in a browser.
This folder is the ONE design source. The Claude design canvas and the mockups zip are copies of it.
Screenshots of the running app are progress checks, never a design.

Order and titles: canvas.json ("order"). Sections:
0. Design system: DesignSystem (colours, type, buttons, chips/status, icons) — use only these.
1. Public website: Landing, CountryGuide, ServiceDetail, PublicUniversities, PublicChat, Travel (client to confirm),
   PublicInfo (privacy/terms), PublicDelete, NotFound
2. Get started: ReferralLanding, SignIn, SignUp, ResetPassword, Otp, AboutYou, BranchPicker, Welcome, Studies, Summary, VerifyEmail
3. Home: Main, HomeFull (study costs + recommended), Waiting, Notifications, Journey, SearchAll
4. Universities: Matches, Search (+filters), University, UniversityDetails (costs & intake tab), Program, MyList, ConsentList
5. Chat: Chat, ChatCatalogue (AI labels), CallRequested
6. Documents: Documents, DocumentsCommon (common + already with us), Upload, DocRejected, DocsLocked
7. Applications: Applications (in progress), ApplicationsFinished, Application (timeline), Offer
8. Me: Me, EditProfile, DeleteAccount, DeleteDone
9. States: Offline, LoadError

Rules: one orange primary action per screen; signed-in app has 4 tabs (Home, Matches, Chat, Me) with Documents,
Applications, Updates under Me; 5 stages (Visa = coming soon); 48px targets; plain words; ₹ lakhs;
AI labels "From our university catalogue" / "From Fly Masters FAQs".
Sample data only. [₹ fee] / [count] / [client] = real value or client figure; hide when missing. No parent access in Release 1.
