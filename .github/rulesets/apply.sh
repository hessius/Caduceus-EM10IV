#!/usr/bin/env bash
# Repository rules and token environment for working with a second contributor. Run once, as the repository owner:
#   bash .github/rulesets/apply.sh
# Safe to re-run: a ruleset with the same name is updated. Undo under Settings > Rules > Rulesets.
# actor_id 5 is the "Repository admin" role, which may bypass.
set -euo pipefail
R=repos/hessius/Caduceus-EM10IV

apply() {
  local body name id
  body=$(cat)
  name=$(printf '%s' "$body" | python3 -c 'import json,sys; print(json.load(sys.stdin)["name"])')
  id=$(gh api "$R/rulesets" --jq ".[] | select(.name == \"$name\") | .id")
  if [ -n "$id" ]; then
    printf '%s' "$body" | gh api -X PUT "$R/rulesets/$id" --input - --jq '"updated: " + .name'
  else
    printf '%s' "$body" | gh api -X POST "$R/rulesets" --input - --jq '"created: " + .name'
  fi
}

apply <<'JSON'
{
  "name": "Protect main",
  "target": "branch",
  "enforcement": "active",
  "bypass_actors": [
    {
      "actor_id": 5,
      "actor_type": "RepositoryRole",
      "bypass_mode": "pull_request"
    }
  ],
  "conditions": {
    "ref_name": {
      "include": [
        "~DEFAULT_BRANCH"
      ],
      "exclude": []
    }
  },
  "rules": [
    {
      "type": "deletion"
    },
    {
      "type": "non_fast_forward"
    },
    {
      "type": "pull_request",
      "parameters": {
        "required_approving_review_count": 1,
        "dismiss_stale_reviews_on_push": true,
        "require_code_owner_review": true,
        "require_last_push_approval": false,
        "required_review_thread_resolution": false
      }
    },
    {
      "type": "required_status_checks",
      "parameters": {
        "strict_required_status_checks_policy": false,
        "required_status_checks": [
          {
            "context": "guard",
            "integration_id": 15368
          },
          {
            "context": "python39",
            "integration_id": 15368
          },
          {
            "context": "launchers (ubuntu-latest)",
            "integration_id": 15368
          },
          {
            "context": "launchers (windows-latest)",
            "integration_id": 15368
          },
          {
            "context": "launchers (macos-latest)",
            "integration_id": 15368
          }
        ]
      }
    }
  ]
}
JSON

apply <<'JSON'
{
  "name": "No force-push or delete outside jbierling branches",
  "target": "branch",
  "enforcement": "active",
  "bypass_actors": [
    {
      "actor_id": 5,
      "actor_type": "RepositoryRole",
      "bypass_mode": "always"
    }
  ],
  "conditions": {
    "ref_name": {
      "include": [
        "~ALL"
      ],
      "exclude": [
        "refs/heads/jbierling/**",
        "~DEFAULT_BRANCH"
      ]
    }
  },
  "rules": [
    {
      "type": "deletion"
    },
    {
      "type": "non_fast_forward"
    }
  ]
}
JSON

apply <<'JSON'
{
  "name": "Only maintainer makes release tags",
  "target": "tag",
  "enforcement": "active",
  "bypass_actors": [
    {
      "actor_id": 5,
      "actor_type": "RepositoryRole",
      "bypass_mode": "always"
    }
  ],
  "conditions": {
    "ref_name": {
      "include": [
        "refs/tags/v*"
      ],
      "exclude": []
    }
  },
  "rules": [
    {
      "type": "creation"
    },
    {
      "type": "update"
    },
    {
      "type": "deletion"
    }
  ]
}
JSON

gh api -X PATCH "$R" --input - --jq '"secret scanning: " + .security_and_analysis.secret_scanning_push_protection.status' <<'JSON'
{"security_and_analysis":{"secret_scanning":{"status":"enabled"},"secret_scanning_push_protection":{"status":"enabled"}}}
JSON

# Environment that holds the Claude token: only workflows running from main can read it.
# Then add the token (see the pull request).
gh api -X PUT "$R/environments/claude" --input - --jq '"environment: " + .name' <<'JSON'
{"deployment_branch_policy":{"protected_branches":false,"custom_branch_policies":true}}
JSON
if ! gh api "$R/environments/claude/deployment-branch-policies" --jq '.branch_policies[].name' | grep -qx main; then
  gh api -X POST "$R/environments/claude/deployment-branch-policies" -f name=main -f type=branch --jq '"allowed branch: " + .name'
fi
