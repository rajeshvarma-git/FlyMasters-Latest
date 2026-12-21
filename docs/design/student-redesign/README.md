# Fly Masters student app — Release 1 redesign (reference mockups)

Static HTML mockups, 390x844 phone frames. Open any *.dc.html in a browser.
Sample data only (Dasari, counselor "Ananya"). [₹ fee] = real catalogue value; hide the row when missing.

Flow order is in canvas.json ("order"). Sections:
- Get started: SignIn, Otp, AboutYou, Welcome (goals), Studies, Summary
- Home: Main, Waiting (no counselor yet), Notifications, Journey
- Universities: Matches, Search (+filters sheet), University, Program, MyList
- Chat: Chat, ChatCatalogue (AI answer labels)
- Documents: Documents, Upload, DocRejected, DocsLocked
- Applications: Applications, Application, Offer
- Me: Me, EditProfile, DeleteAccount, DeleteDone
- States: Offline, LoadError

Rules: one primary (orange) action per screen; 4 tabs (Home, Matches, Chat, Me); 5 stages always visible
(Profile, Shortlist, Apply, Offer, Visa = coming soon); 48px targets; plain words, ₹ lakhs.
Not in Release 1: parent access, visa/enrolment flows.
