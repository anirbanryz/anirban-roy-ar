ANIRBAN ROY AR — Phase 1
Upload all files to a new GitHub repository, then connect it in Cloudflare Pages (no build command, output folder /).
Use a NEW Firebase project: publishing firestore.rules in your existing app's project would break that app.
Test banner: in Firestore add collection "banners", one document: title (string), subtitle (string),
imageUrl (string, any https image), batchId (string), order (number), published (boolean true).
