"""Glassmorphism theme for the BolBodh learning experience."""

from __future__ import annotations

_CSS = r"""
<style>
:root {
  --eggshell: #f4f1de;
  --eggshell-900: #fdfcf8;
  --eggshell-700: #f8f6ea;
  --burnt-peach: #e07a5f;
  --burnt-peach-800: #f3cbc0;
  --twilight: #3d405b;
  --twilight-deep: #252737;
  --twilight-muted: #5a5e87;
  --twilight-900: #d4d6e2;
  --muted-teal: #81b29a;
  --muted-teal-700: #b3d0c2;
  --muted-teal-900: #e6efeb;
  --apricot: #f2cc8f;
  --apricot-800: #faead1;
  --glass: rgba(253, 252, 248, .76);
  --glass-line: rgba(61, 64, 91, .12);
  --glass-shadow: 0 16px 38px rgba(61, 64, 91, .1);
  --hat-radius: 20px;
}

html, body, [class*="css"] {
  font-family: 'Aptos', 'Segoe UI Variable', 'Segoe UI', sans-serif;
}
.stApp {
  color: var(--twilight-deep);
  background:
    radial-gradient(ellipse at 84% 7%, rgba(129, 178, 154, .2), transparent 30rem),
    radial-gradient(ellipse at 7% 84%, rgba(224, 122, 95, .12), transparent 27rem),
    linear-gradient(145deg, var(--twilight-900), var(--eggshell-700) 55%, var(--eggshell));
}
#MainMenu, footer, header [data-testid="stToolbar"] { visibility: hidden; }
header[data-testid="stHeader"] { background: transparent; }
.st-key-mobile-navigation { display: none; }
.block-container { max-width: 1320px; padding: 1.3rem 1.5rem 3.5rem; }
[data-testid="stMainBlockContainer"] {
  margin: 1rem auto 2rem;
  border: 1px solid rgba(61, 64, 91, .1);
  border-radius: 26px;
  background: rgba(253, 252, 248, .76);
  box-shadow: 0 22px 56px rgba(61, 64, 91, .12);
  backdrop-filter: blur(18px);
}
[data-testid="stHorizontalBlock"] { align-items: stretch; }
[data-testid="stColumn"] { min-width: 0; }
[data-testid="stMainBlockContainer"] p,
[data-testid="stMainBlockContainer"] li,
[data-testid="stMainBlockContainer"] strong,
[data-testid="stMainBlockContainer"] code {
  overflow-wrap: anywhere;
}
[data-testid="stMainBlockContainer"] [data-testid="stDataFrame"],
[data-testid="stMainBlockContainer"] [data-testid="stTable"] {
  max-width: 100%;
  overflow: hidden;
  border: 1px solid var(--glass-line);
  border-radius: 14px;
}
h1, h2, h3, h4 { color: var(--twilight); font-family: 'Aptos Display', 'Segoe UI Variable Display', 'Segoe UI', sans-serif; letter-spacing: -.025em; }
h1 { font-weight: 800; }
h2, h3, h4 { font-weight: 700; }
p, li, label { color: var(--twilight); }
small, .hat-muted { color: var(--twilight-muted); }

[data-testid="stSidebar"] {
  background: rgba(253, 252, 248, .94);
  border-right: 1px solid rgba(61, 64, 91, .12);
}
[data-testid="stSidebar"] .block-container { padding: 1.25rem 1rem 2rem; }
[data-testid="stSidebar"] h3,
[data-testid="stSidebar"] h4 { color: var(--twilight); }
[data-testid="stSidebar"] p,
[data-testid="stSidebar"] label,
[data-testid="stSidebar"] [data-testid="stWidgetLabel"] p { color: var(--twilight); }
[data-testid="stSidebar"] hr { border-color: rgba(61, 64, 91, .14); }
.hat-nav-label {
  margin: .55rem 0 .24rem;
  color: #46725d;
  font-size: .64rem;
  font-weight: 800;
  letter-spacing: .14em;
  text-transform: uppercase;
}
[data-testid="stSidebar"] [data-testid="stPageLink"] a {
  display: flex;
  align-items: center;
  min-height: 2.45rem;
  padding: .35rem .65rem;
  color: var(--twilight);
  border-radius: 12px;
  margin: .1rem 0;
  transition: background .18s ease, color .18s ease, transform .18s ease;
}
[data-testid="stSidebar"] [data-testid="stPageLink"] a:hover {
  color: var(--twilight-deep);
  background: var(--muted-teal-900);
  transform: translateX(2px);
}
[data-testid="stSidebar"] [data-testid="stPageLink"] a[aria-current="page"] {
  color: var(--twilight-deep);
  background: var(--burnt-peach-800);
  box-shadow: inset 3px 0 var(--burnt-peach);
}
[data-testid="stSidebar"] [data-baseweb="select"] > div {
  color: var(--twilight-deep) !important;
  background: rgba(248, 246, 234, .9) !important;
  border-color: rgba(61, 64, 91, .16) !important;
  border-radius: 12px !important;
}
[data-testid="stSidebar"] .stButton > button {
  color: var(--twilight);
  background: rgba(248, 246, 234, .92);
  border-color: rgba(61, 64, 91, .14);
}
[data-testid="stSidebar"] .stButton > button:hover {
  color: var(--twilight-deep);
  background: var(--muted-teal-900);
  border-color: var(--muted-teal);
}
.hat-logo-frame {
  width: 116px;
  box-sizing: border-box;
  overflow: hidden;
  margin: .05rem 0 .45rem;
  padding: .35rem;
  border: 1px solid rgba(61, 64, 91, .12);
  border-radius: 16px;
  background: var(--eggshell-900);
  box-shadow: 0 12px 28px rgba(12, 13, 18, .18);
}
.hat-logo-frame img { display: block; width: 100%; height: auto; border-radius: 12px; }

.hat-status { display: flex; align-items: center; gap: .48rem; color: var(--twilight); font-size: .82rem; padding: .18rem 0; }
.hat-status-dot { width: .48rem; height: .48rem; display: inline-block; border-radius: 50%; }
.hat-status-dot.is-ok { background: var(--muted-teal); box-shadow: 0 0 0 3px rgba(129, 178, 154, .18); }
.hat-status-dot.is-warn { background: var(--apricot); box-shadow: 0 0 0 3px rgba(242, 204, 143, .18); }
.hat-status-panel {
  min-height: 3.3rem;
  display: flex;
  align-items: center;
  gap: .75rem;
  padding: .7rem .8rem;
  border: 1px solid var(--glass-line);
  border-radius: 14px;
  background: rgba(230, 239, 235, .62);
}
.hat-status-panel .hat-status-dot { flex: 0 0 .55rem; }
.hat-status-panel strong, .hat-status-panel small { display: block; }
.hat-status-panel strong { color: var(--twilight); }
.hat-status-panel small { margin-top: .15rem; color: var(--twilight-muted); overflow-wrap: anywhere; }

.hat-hero, .hat-card, .hat-answer, .hat-tip-card,
[data-testid="stVerticalBlockBorderWrapper"] {
  border: 1px solid var(--glass-line);
  border-radius: var(--hat-radius);
  background: var(--glass);
  box-shadow: var(--glass-shadow);
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(16px);
}
.hat-hero {
  position: relative;
  overflow: hidden;
  margin-bottom: 1.1rem;
  padding: 1.65rem 1.8rem;
}
.hat-hero h1 { margin: .2rem 0 .45rem; }
.hat-hero p { color: var(--twilight); line-height: 1.65; }
.hat-dashboard-hero {
  display: grid;
  grid-template-columns: minmax(0, 1.3fr) minmax(230px, .7fr);
  align-items: center;
  gap: 1.5rem;
  min-height: 330px;
  padding: 2rem 2.1rem 1.75rem;
  border-color: rgba(61, 64, 91, .12);
  color: var(--twilight-deep);
  background:
    radial-gradient(circle at 88% 12%, rgba(129, 178, 154, .24), transparent 18rem),
    linear-gradient(125deg, rgba(253, 252, 248, .96), rgba(244, 241, 222, .92));
  box-shadow: 0 20px 46px rgba(61, 64, 91, .12);
}
.hat-hero-copy { min-width: 0; }
.hat-dashboard-hero h1 { color: var(--twilight); max-width: 720px; margin: 1.1rem 0 .6rem; font-size: clamp(2.15rem, 4vw, 3.05rem); }
.hat-dashboard-hero p { max-width: 690px; color: var(--twilight); font-size: 1.02rem; }
.hat-hero-topline { display: flex; justify-content: space-between; align-items: center; gap: .8rem; }
.hat-eyebrow { color: #46725d; font-size: .7rem; font-weight: 700; letter-spacing: .15em; }
.hat-hero-pill {
  border: 1px solid rgba(61, 64, 91, .14);
  border-radius: 999px;
  padding: .35rem .65rem;
  color: var(--twilight);
  background: rgba(253, 252, 248, .76);
  font-size: .64rem;
  font-weight: 700;
  letter-spacing: .1em;
}
.hat-context-chips { display: flex; flex-wrap: wrap; gap: .5rem; margin-top: 1rem; }
.hat-context-chips span {
  border: 1px solid rgba(61, 64, 91, .14);
  border-radius: 999px;
  background: rgba(253, 252, 248, .8);
  color: var(--twilight);
  padding: .36rem .7rem;
  font-size: .75rem;
}
.hat-learning-orbit {
  position: relative;
  width: min(100%, 270px);
  aspect-ratio: 1;
  margin: 0 auto;
  display: grid;
  place-items: center;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(129, 178, 154, .16), transparent 68%);
}
.hat-orbit-ring {
  position: absolute;
  inset: 12%;
  border: 1px solid rgba(61, 64, 91, .18);
  border-radius: 50%;
}
.hat-orbit-ring.is-wide {
  transform: rotate(-24deg) scaleY(.64);
  animation: hatOrbitWide 28s linear infinite;
}
.hat-orbit-ring.is-tall {
  transform: rotate(28deg) scaleY(.72);
  border-color: rgba(224, 122, 95, .3);
  animation: hatOrbitTall 36s linear infinite reverse;
}
.hat-orbit-core {
  z-index: 1;
  width: 116px;
  height: 116px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  border: 1px solid rgba(61, 64, 91, .16);
  border-radius: 50%;
  background: radial-gradient(circle at 32% 26%, rgba(253, 252, 248, .96), rgba(179, 208, 194, .9) 58%, rgba(129, 178, 154, .86));
  box-shadow: 0 14px 36px rgba(61, 64, 91, .16), inset 0 1px 14px rgba(253, 252, 248, .52);
  animation: hatCoreBreathe 5.2s ease-in-out infinite;
}
.hat-orbit-core strong { color: var(--twilight); font-family: 'Aptos Display', 'Segoe UI Variable Display', 'Segoe UI', sans-serif; font-size: 2.8rem; line-height: 1; }
.hat-orbit-core small { margin-top: .35rem; color: var(--twilight-deep); font-size: .52rem; font-weight: 800; letter-spacing: .12em; }
.hat-orbit-node {
  position: absolute;
  z-index: 2;
  min-width: 76px;
  padding: .48rem .6rem;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: .35rem;
  border: 1px solid rgba(61, 64, 91, .12);
  border-radius: 12px;
  background: rgba(253, 252, 248, .9);
  box-shadow: 0 8px 20px rgba(61, 64, 91, .12);
  backdrop-filter: blur(12px);
  animation: hatNodeFloat 4.6s ease-in-out infinite;
}
.hat-orbit-node span { color: var(--burnt-peach); font-size: .95rem; font-weight: 800; }
.hat-orbit-node small { color: var(--twilight); font-size: .53rem; font-weight: 800; letter-spacing: .09em; }
.node-ask { top: 10%; right: 3%; animation-delay: -.8s; }
.node-learn { top: 42%; left: -1%; animation-delay: -2.3s; }
.node-practice { right: 2%; bottom: 10%; animation-delay: -3.4s; }
.hat-learning-orbit:hover .hat-orbit-ring { animation-duration: 15s; }
.hat-learning-orbit:hover .hat-orbit-core { animation-duration: 2.8s; }
.hat-card { padding: 1rem 1.15rem; }
.hat-stat { text-align: left; min-height: 5.6rem; }
.hat-stat .hat-stat-value { color: var(--twilight); font-size: 1.75rem; font-weight: 800; letter-spacing: -.02em; }
.hat-stat .hat-stat-label { color: var(--twilight-muted); font-size: .72rem; font-weight: 700; text-transform: uppercase; letter-spacing: .07em; }
.hat-answer { padding: 1.1rem 1.25rem; }
.hat-section { margin-bottom: .9rem; }
.hat-section:last-child { margin-bottom: 0; }
.hat-section-title { color: #a23b1f; font-size: .78rem; font-weight: 800; text-transform: uppercase; letter-spacing: .07em; margin-bottom: .25rem; }
.hat-section-body { color: var(--twilight-deep); font-size: .98rem; line-height: 1.62; }
.hat-badge { display: inline-block; border: 1px solid transparent; border-radius: 999px; padding: .18rem .5rem; font-size: .72rem; font-weight: 700; letter-spacing: .05em; text-transform: uppercase; }
.hat-badge.live { color: #2f4c3e; background: #e6efeb; border-color: #b3d0c2; }
.hat-badge.seed { color: #442d08; background: #fcf5e8; border-color: #f2cc8f; }
.hat-badge.finetuned { color: #3d405b; background: #d4d6e2; border-color: #a9acc6; }
.hat-badge.neutral { color: var(--twilight); background: rgba(212, 214, 226, .42); border-color: rgba(61, 64, 91, .16); }
.hat-question { color: var(--twilight); background: rgba(230, 239, 235, .9); border-left: 3px solid var(--muted-teal); padding: .6rem .85rem; border-radius: 8px; font-weight: 600; }

.hat-tip-card { height: 100%; min-height: 10rem; padding: 1.1rem 1.2rem; background: rgba(253, 252, 248, .88); }
.hat-tip-icon { color: var(--burnt-peach); font-size: 1.45rem; line-height: 1; }
.hat-tip-title { color: var(--twilight); font-size: 1rem; font-weight: 800; margin-top: .7rem; }
.hat-tip-card p { color: var(--twilight); font-size: .86rem; line-height: 1.5; margin: .3rem 0 .7rem; }
.hat-tip-footer { color: var(--twilight-muted); font-size: .61rem; font-weight: 800; letter-spacing: .13em; }
.hat-learning-loop { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: .8rem; margin: 1.25rem 0 1.6rem; }
.hat-learning-loop > div {
  display: grid;
  grid-template-columns: 2.25rem 1fr;
  grid-template-rows: auto auto;
  column-gap: .65rem;
  align-items: center;
  padding: .9rem 1rem;
  border: 1px solid var(--glass-line);
  border-radius: 16px;
  background: rgba(253, 252, 248, .84);
  box-shadow: 0 8px 22px rgba(61, 64, 91, .08);
  backdrop-filter: blur(12px);
}
.hat-loop-icon { grid-row: 1 / span 2; display: grid; place-items: center; width: 2.1rem; height: 2.1rem; border-radius: 11px; background: rgba(224, 122, 95, .16); color: #a23b1f !important; font-size: .75rem; font-weight: 800; }
.hat-learning-loop strong { color: var(--twilight); font-size: .83rem; }
.hat-learning-loop small { color: var(--twilight-muted); font-size: .72rem; }

.hat-welcome-card {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(190px, .65fr);
  align-items: center;
  gap: 1.5rem;
  min-height: 210px;
  margin-bottom: 1.35rem;
  padding: 1.55rem 1.8rem;
  overflow: hidden;
  border: 1px solid rgba(61, 64, 91, .12);
  border-radius: var(--hat-radius);
  background:
    radial-gradient(circle at 88% 18%, rgba(129, 178, 154, .22), transparent 16rem),
    linear-gradient(120deg, rgba(253, 252, 248, .96), rgba(244, 241, 222, .92));
  box-shadow: var(--glass-shadow);
}
.hat-welcome-copy { min-width: 0; }
.hat-welcome-copy h1 { margin: .45rem 0 .4rem; color: var(--twilight); font-size: clamp(1.8rem, 3.3vw, 2.6rem); }
.hat-welcome-copy p { max-width: 620px; margin-bottom: .85rem; color: var(--twilight); line-height: 1.55; }
.hat-welcome-card .hat-eyebrow { color: #46725d; }
.hat-welcome-card .hat-context-chips span { background: rgba(253, 252, 248, .86); }
.hat-welcome-art {
  position: relative;
  display: grid;
  place-items: center;
  justify-self: center;
  width: 190px;
  aspect-ratio: 1;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(129, 178, 154, .28), rgba(230, 239, 235, .2) 58%, transparent 72%);
}
.hat-welcome-mark {
  display: grid;
  place-items: center;
  width: 112px;
  aspect-ratio: 1;
  border: 1px solid rgba(61, 64, 91, .14);
  border-radius: 50%;
  color: var(--twilight);
  background: linear-gradient(145deg, var(--eggshell-900), var(--muted-teal-700));
  box-shadow: 0 16px 34px rgba(61, 64, 91, .16), inset 0 1px 12px rgba(253, 252, 248, .66);
  font-family: 'Aptos Display', 'Segoe UI Variable Display', 'Segoe UI', sans-serif;
  font-size: 3rem;
  font-weight: 800;
  animation: hatCoreBreathe 5.2s ease-in-out infinite;
}
.hat-welcome-tag {
  position: absolute;
  padding: .38rem .55rem;
  border: 1px solid rgba(61, 64, 91, .12);
  border-radius: 10px;
  color: var(--twilight);
  background: rgba(253, 252, 248, .92);
  box-shadow: 0 6px 16px rgba(61, 64, 91, .1);
  font-size: .56rem;
  font-weight: 800;
  letter-spacing: .08em;
  animation: hatNodeFloat 4.6s ease-in-out infinite;
}
.tag-ask { top: 12%; right: 2%; }
.tag-learn { left: 0; top: 46%; animation-delay: -1.5s; }
.tag-practice { right: 1%; bottom: 10%; animation-delay: -2.6s; }
.hat-card-kicker { margin-bottom: .55rem; color: #46725d; font-size: .64rem; font-weight: 800; letter-spacing: .13em; }
.hat-focus-line {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: .75rem;
  margin: .8rem 0;
  padding: .65rem .8rem;
  border: 1px solid rgba(61, 64, 91, .1);
  border-radius: 12px;
  background: rgba(230, 239, 235, .7);
}
.hat-focus-line span { color: var(--twilight-muted); font-size: .75rem; }
.hat-focus-line strong { color: var(--twilight); font-size: .8rem; text-align: right; }
.hat-learning-plan {
  height: 100%;
  box-sizing: border-box;
  padding: 1.3rem 1.35rem;
  border: 1px solid rgba(61, 64, 91, .16);
  border-radius: var(--hat-radius);
  color: var(--eggshell-900);
  background: linear-gradient(145deg, var(--twilight), var(--twilight-deep));
  box-shadow: 0 16px 34px rgba(61, 64, 91, .18);
}
.hat-learning-plan .hat-card-kicker { color: var(--apricot); }
.hat-learning-plan h3 { margin: 0 0 .9rem; color: var(--eggshell-900); font-size: 1.15rem; }
.hat-plan-step { display: flex; align-items: center; gap: .7rem; padding: .5rem 0; border-top: 1px solid rgba(253, 252, 248, .12); }
.hat-plan-step > span {
  display: grid;
  place-items: center;
  flex: 0 0 2rem;
  width: 2rem;
  height: 2rem;
  border-radius: 10px;
  color: var(--twilight-deep);
  background: var(--apricot);
  font-size: .68rem;
  font-weight: 800;
}
.hat-plan-step strong, .hat-plan-step small { display: block; }
.hat-plan-step strong { color: var(--eggshell-900); font-size: .8rem; }
.hat-plan-step small { color: var(--twilight-900); font-size: .7rem; }

.stButton > button, .stDownloadButton > button {
  min-height: 2.65rem;
  border: 1px solid rgba(61, 64, 91, .16);
  border-radius: 12px;
  color: var(--twilight);
  background: rgba(253, 252, 248, .9);
  font-weight: 700;
  transition: transform .12s ease, box-shadow .18s ease, background .18s ease;
  backdrop-filter: blur(10px);
}
.stButton > button:hover, .stDownloadButton > button:hover {
  color: var(--twilight-deep);
  border-color: var(--muted-teal);
  background: rgba(230, 239, 235, .96);
  box-shadow: 0 8px 20px rgba(61, 64, 91, .12);
}
.stButton > button:active { transform: translateY(1px); }
.stButton > button[kind="primary"] {
  color: var(--twilight-deep);
  border-color: var(--burnt-peach);
  background: linear-gradient(120deg, var(--burnt-peach), #e79680);
  box-shadow: 0 8px 20px rgba(224, 122, 95, .24);
}
.stButton > button[kind="primary"]:hover {
  background: linear-gradient(120deg, #d7502b, var(--burnt-peach));
  box-shadow: 0 10px 24px rgba(224, 122, 95, .3);
}
.stTextArea textarea, .stTextInput input, [data-baseweb="select"] > div {
  color: var(--twilight-deep) !important;
  border-color: rgba(61, 64, 91, .2) !important;
  border-radius: 12px !important;
  background: rgba(253, 252, 248, .72) !important;
  backdrop-filter: blur(10px);
}
.stTextArea textarea:focus, .stTextInput input:focus { border-color: var(--muted-teal) !important; }
[data-testid="stBottom"] > div {
  border-top: 1px solid rgba(61, 64, 91, .12);
  background: rgba(244, 241, 222, .96) !important;
  backdrop-filter: blur(16px);
}
[data-testid="stChatInput"] {
  border: 1px solid rgba(61, 64, 91, .16) !important;
  border-radius: 14px !important;
  background: rgba(253, 252, 248, .98) !important;
  box-shadow: 0 8px 20px rgba(61, 64, 91, .08);
}
.stChatInput textarea { color: var(--twilight-deep) !important; background: transparent !important; }
.hat-note { border: 1px dashed rgba(61, 64, 91, .22); border-radius: 12px; padding: .7rem .9rem; color: var(--twilight); background: rgba(253, 252, 248, .72); font-size: .87rem; backdrop-filter: blur(10px); }
.hat-warn { border-left: 3px solid var(--burnt-peach); border-radius: 10px; padding: .55rem .8rem; color: #36140a; background: var(--burnt-peach-800); font-size: .87rem; }
[data-testid="stVerticalBlockBorderWrapper"] { border-color: var(--glass-line); }
[data-testid="stAlert"] { border-radius: 14px; }
.stTabs [data-baseweb="tab-list"] { gap: .35rem; }
.stTabs [data-baseweb="tab"] { border-radius: 10px 10px 0 0; font-weight: 700; }
button:focus-visible, a:focus-visible, input:focus-visible, textarea:focus-visible {
  outline: 2px solid var(--apricot);
  outline-offset: 3px;
}
.hat-card, .hat-tip-card, [data-testid="stVerticalBlockBorderWrapper"] {
  transition: transform .2s ease, border-color .2s ease, box-shadow .2s ease;
}
.hat-card:hover, .hat-tip-card:hover, [data-testid="stVerticalBlockBorderWrapper"]:hover {
  border-color: rgba(129, 178, 154, .7);
  box-shadow: 0 22px 54px rgba(61, 64, 91, .16);
}
@keyframes hatOrbitWide {
  from { transform: rotate(-24deg) scaleY(.64); }
  to { transform: rotate(336deg) scaleY(.64); }
}
@keyframes hatOrbitTall {
  from { transform: rotate(28deg) scaleY(.72); }
  to { transform: rotate(388deg) scaleY(.72); }
}
@keyframes hatCoreBreathe {
  0%, 100% { transform: scale(1); box-shadow: 0 14px 36px rgba(12, 13, 18, .24), inset 0 1px 14px rgba(253, 252, 248, .24); }
  50% { transform: scale(1.045); box-shadow: 0 18px 42px rgba(12, 13, 18, .3), inset 0 1px 18px rgba(253, 252, 248, .32); }
}
@keyframes hatNodeFloat {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-7px); }
}
@keyframes hatFade { from { opacity: 0; transform: translateY(5px); } to { opacity: 1; transform: none; } }
.hat-fade { animation: hatFade .24s ease both; }
@media (max-width: 720px) {
  .block-container { padding: 1rem .9rem 2.5rem; }
  [data-testid="stMainBlockContainer"] { margin: .35rem auto 1rem; padding: 1rem .75rem 2rem; border-radius: 18px; }
  [data-testid="stSidebar"],
  [data-testid="stSidebarCollapsedControl"] { display: none !important; }
  .st-key-mobile-navigation {
    position: relative;
    display: block;
    width: auto;
    margin: .25rem auto .7rem;
    padding: .4rem;
    border: 1px solid var(--glass-line);
    border-radius: 16px;
    background: rgba(253, 252, 248, .96);
    box-shadow: 0 10px 24px rgba(61, 64, 91, .12);
    backdrop-filter: blur(16px);
  }
  .hat-mobile-brand {
    display: flex;
    align-items: center;
    gap: .4rem;
    margin: 0 0 .25rem .1rem;
    color: var(--twilight);
    font-size: .9rem;
  }
  .hat-mobile-brand img {
    width: 1.35rem;
    height: 1.35rem;
    object-fit: cover;
    border: 1px solid var(--glass-line);
    border-radius: 8px;
  }
  .st-key-mobile-navigation [data-testid="stHorizontalBlock"] { gap: .3rem; }
  .st-key-mobile-navigation [data-testid="stPageLink"] a {
    justify-content: flex-start;
    gap: .25rem;
    min-height: 2.05rem;
    padding: .2rem .3rem;
    border: 1px solid var(--glass-line);
    border-radius: 11px;
    color: var(--twilight);
    background: rgba(244, 241, 222, .62);
    font-size: .65rem;
    text-align: center;
    white-space: normal;
  }
  .st-key-mobile-navigation [data-testid="stPageLink"] p {
    margin: 0;
    overflow: visible;
    overflow-wrap: anywhere;
    text-overflow: clip;
    white-space: normal;
  }
  .st-key-mobile-navigation .st-key-mobile-nav-item-active [data-testid="stPageLink"] a {
    border-color: var(--muted-teal);
    color: var(--twilight-deep);
    background: var(--muted-teal-900);
    box-shadow: inset 0 -2px var(--muted-teal);
  }
  [data-testid="stMainBlockContainer"] [data-testid="stHorizontalBlock"] { gap: .55rem; }
  .st-key-settings-session [data-testid="stHorizontalBlock"] { flex-direction: column; }
  .st-key-chat-controls [data-testid="stHorizontalBlock"] { flex-direction: column; }
  .st-key-dashboard-actions [data-testid="stHorizontalBlock"] { flex-direction: column; }
  .st-key-settings-session [data-testid="stColumn"],
  .st-key-chat-controls [data-testid="stColumn"],
  .st-key-dashboard-actions [data-testid="stColumn"] {
    flex: 1 1 100% !important;
    width: 100% !important;
    max-width: 100% !important;
  }
  .st-key-dashboard-metrics [data-testid="stHorizontalBlock"],
  .st-key-evaluation-metrics [data-testid="stHorizontalBlock"] { flex-wrap: wrap; }
  .st-key-dashboard-metrics [data-testid="stColumn"],
  .st-key-evaluation-metrics [data-testid="stColumn"] {
    flex: 1 1 calc(50% - .4rem) !important;
    width: calc(50% - .4rem) !important;
    max-width: calc(50% - .4rem) !important;
  }
  .hat-stat { min-width: 0; }
  .hat-stat .hat-stat-value { font-size: clamp(1.35rem, 6vw, 1.75rem); }
  .hat-stat .hat-stat-label { font-size: .64rem; overflow-wrap: anywhere; }
  .hat-status-panel { min-height: 0; }
  .hat-dashboard-hero { padding: 1.4rem; }
  .hat-dashboard-hero { grid-template-columns: 1fr; }
  .hat-welcome-card { grid-template-columns: 1fr; gap: .3rem; padding: 1.25rem; }
  .hat-welcome-art { width: 150px; }
  .hat-welcome-mark { width: 88px; font-size: 2.4rem; }
  .hat-focus-line { align-items: flex-start; flex-direction: column; }
  .hat-focus-line strong { text-align: left; }
  .hat-learning-orbit { width: min(100%, 220px); margin-top: .5rem; }
  .hat-hero-topline { align-items: flex-start; flex-direction: column; }
  .hat-learning-loop { grid-template-columns: 1fr; }
}
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: .01ms !important;
    animation-iteration-count: 1 !important;
    scroll-behavior: auto !important;
    transition-duration: .01ms !important;
  }
}
</style>
"""


def inject_css() -> None:
    """Render the stylesheet into the current Streamlit page."""
    import streamlit as st

    st.markdown(_CSS, unsafe_allow_html=True)
