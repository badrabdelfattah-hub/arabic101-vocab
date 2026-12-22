/* =====================================================================
   SITE SETTINGS — you can edit this file on GitLab.
   accessCode: the code students type to open the site (share it on Canvas).
   Change the text between the quotation marks, then commit.
   Note: this keeps casual visitors out; it is not real security.
   ===================================================================== */
window.SITE_CONFIG = {
  accessCode: "arabic101",
  siteTitle: "Al-Kitaab Vocabulary & Stories",
  courseLine: "ARABIC 101 · Al-Kitaab Part One · Chapters 1–6",

  // Welcome screen (shown once, before students type their first name)
  welcomeTitle: "Welcome to the ARABIC 101 Practice Site",
  welcomeText: "This site was designed by Dr. Badr Badr for ARABIC 101 students at Duke University. For each chapter of Al-Kitaab Part One (Chapters 1–6) you can study the vocabulary with flashcards, practise it from recognition to games, and watch the chapter story and answer its questions.",
  welcomeNote: "Your answers are sent to your instructor so he can follow your progress and help you. Only your first name is recorded.",

  // Label added to each row in the Google Sheet, so you can tell this site apart from the Activities & Games site.
  sheetTag: "Vocab & Stories",

  // Google Sheet link (Apps Script "Web app" URL). Leave "" to turn sending off.
  trackingUrl: "https://script.google.com/macros/s/AKfycbxvMVLjRLj-ikGj638xWuPueG24KUwg8bQ9n5WzsKAZbUHR9bGXKCsClKOzVtjD7Ovy/exec"
};
