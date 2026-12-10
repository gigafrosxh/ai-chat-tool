#!/usr/bin/env bash
set -euo pipefail

owner=gigafrosxh
repository=ai-chat-tool
title='Agentfolio · Produktentwicklung'
project_number=$(gh project list --owner "$owner" --limit 1000 --format json --jq '.projects[] | select(.title == "Agentfolio · Produktentwicklung") | .number')
if [[ "$project_number" == *$'\n'* ]]; then
  echo "Mehrere passende Projekte. Titel in GitHub eindeutig machen." >&2
  exit 1
fi
if [[ -z "$project_number" ]]; then
  project_number=$(gh project create --owner "$owner" --title "$title" --format json --jq '.number')
fi
gh project link "$project_number" --owner "$owner" --repo "$owner/$repository"
issue_urls=$(gh api --paginate "repos/$owner/$repository/issues?state=all&per_page=100" --jq '.[] | select(.pull_request == null) | .html_url')
while IFS= read -r url; do
  [[ -z "$url" ]] && continue
  gh project item-add "$project_number" --owner "$owner" --url "$url" >/dev/null
done <<< "$issue_urls"
gh project view "$project_number" --owner "$owner" --format json --jq '.url'
