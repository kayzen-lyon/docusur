// L'application s'ouvre sur /app.html : le routeur attend « / ».
if (location.pathname.endsWith(".html")) history.replaceState(null, "", "/" + location.search + location.hash);
