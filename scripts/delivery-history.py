"""Rebuild the GitHub-readable change index from complete local Git history."""
import collections
import datetime
import pathlib
import re
import subprocess
import sys

root = pathlib.Path(__file__).resolve().parents[1]
url = "https://github.com/rajeshvarma-git/FlyMasters-Latest"
def git(*args):
    return subprocess.check_output(["git", *args], cwd=root, encoding="utf-8")

if git("rev-parse","--is-shallow-repository").strip() == "true":
    sys.exit("Fetch complete history first with git fetch --unshallow origin.")
head = git("rev-parse", "--verify", (sys.argv[1] if len(sys.argv)>1 else "HEAD")+"^{commit}").strip()
main = git("rev-parse","--verify","origin/main^{commit}").strip()
commits = git("log", head, "--format=%H%x09%at%x09%s").splitlines()
shared = set(git("rev-list",main).splitlines())
ist = datetime.timezone(datetime.timedelta(hours=5,minutes=30))
groups = collections.defaultdict(list)
days = collections.defaultdict(set)
areas = collections.defaultdict(set)
prs = set()
for line in commits:
    sha, ts, title = line.split("\t",2)
    day = datetime.datetime.fromtimestamp(int(ts),ist).date().isoformat()
    month = day[:7]
    days[month].add(day)
    # Only explicit GitHub merge or squash references. Do not guess PRs by date.
    pr = re.search(r"Merge pull request #(\d+) |\(#(\d+)\)$",title)
    link = ""
    if pr:
        num = pr.group(1) or pr.group(2)
        prs.add(num)
        link = f"[#{num}]({url}/pull/{num})"
    safe = title.replace("|","&#124;").replace("<","&lt;").replace(">","&gt;").replace("`","'")
    where = "shared" if sha in shared else "dev"
    groups[month].append((day,f"| {day} | [{sha[:7]}]({url}/commit/{sha}) | {link} | {where} | {safe} |"))
# Exclude the imported root snapshot and merge commits from path frequency.
for line in git("log",head,"--no-merges","--min-parents=1","--format=@@%H","--name-only").splitlines():
    if line.startswith("@@"):
        commit = line[2:]
    elif line:
        parts = line.split("/")
        key = "/".join(parts[:3]) if line.startswith("src/portals/") else (
            parts[0] if parts[0] in {"server","tests","docs","scripts"} else "Other and shared files")
        areas[key].add(commit)

out = ["# Change history", "",
    f"Through [{head[:7]}]({url}/commit/{head}) · compared with [main {main[:7]}]({url}/commit/{main}) · {len(commits)} commits · {len(prs)} distinct PR numbers in commit titles.",
    "", "Author dates use India time. Shared means reachable from both revisions. Dev means outside the compared main history. Counts include merges and repeated changes. A blank PR means no explicit merge or squash number in the title. A commit records a change, not acceptance, a deployment or time spent.",
    "", "[Live development history]("+url+"/commits/fix/student-atomic-intake/) · [Pull requests]("+url+"/pulls?q=is%3Apr) · [Release evidence](README.md)",
    "", "## Activity by month", "", "| Month | Commits | Distinct commit dates |", "|---|---:|---:|"]
for month in sorted(groups):
    out.append(f"| {month} | {len(groups[month])} | {len(days[month])} |")
out.extend(["","## Areas changed","","Count of non-merge commits touching each directory after initial import. A single change can touch several areas. Shared server work can serve many portals. Never add the column to estimate hours.","","| Area | Commits touching area |","|---|---:|"])
for name, ids in sorted(areas.items(),key=lambda x:(-len(x[1]),x[0])):
    out.append(f"| {name} | {len(ids)} |")
for month in sorted(groups,reverse=True):
    out.extend(["",f"## {month}","","| Date | Diff | PR | History | Commit title |","|---|---|---|---|---|"])
    out.extend(row for _,row in sorted(groups[month], key=lambda p:p[0],reverse=True))
(root/"docs/delivery").mkdir(exist_ok=True)
(root/"docs/delivery/history.md").write_text("\n".join(out)+"\n",encoding="utf-8")
