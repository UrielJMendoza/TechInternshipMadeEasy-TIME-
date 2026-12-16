export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="footer-brand">
        <a className="brand" href="/">Timley</a>
        <p>Internships and new-grad jobs, newest first.</p>
      </div>
      <nav className="footer-links" aria-label="Footer navigation">
        <a href="/account">My account</a>
        <a href="/pay">Pay guide</a>
        <a href="/today">Daily picks</a>
        <a href="/jobs">All jobs</a>
        <a href="/internships/new">New this week</a>
        <a href="/internships">Browse by field or state</a>
        <a href="/autofill">Application autofill</a>
        <a href="/saved">Application tracker</a>
        <a href="/how-it-works">How it works</a>
        <a href="/inbox">Saved search inbox</a>
        <a href="/feed.xml">RSS feed</a>
        <a href="/resume-match">Résumé match</a>
        <a href="/practice">Interview practice</a>
        <a href="/alerts">Job alerts</a>
      </nav>
    </footer>
  );
}
