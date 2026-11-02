Deploy the current local code to the Vultr server using `deploy.sh`.

Steps:
1. Run `git status --short` and `git log origin/main..HEAD --oneline`. Tell the user what will go live (uncommitted changes block the deploy; unpushed commits will be pushed).
2. Confirm with the user before deploying, since this publishes to production.
3. Run `./deploy.sh` from the repo root. If it reports DEPLOY_HOST is not set, tell the user to create `.deploy.env` (see the script header) and stop.
4. Report the result: show the final checks from `infra/deploy-vultr.sh` (containers, ports, nginx) and flag any line marked with ✗.
