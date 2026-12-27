# 27 Dec 2026: version number at the bottom of Help

Martin asked (27 Dec) that every app show its version at the bottom of its Help page, to tell builds apart.
Done by a helper of the coordinator (session_0121bgnF35cFNyj9ZFQ27Qea), branch `help/version-line`. No version bump, nothing released.

The Help page ends with "Play app: <versionName> (<versionCode>) · Website version: <build>" (website version only in a browser). Existing strings reused. The app shows the website, so no new app build is needed; it appears once this is merged and deployed.

npm test and npm run build passed. Not seen on a phone.
