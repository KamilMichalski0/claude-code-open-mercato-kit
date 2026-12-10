# Rolling the gates out as company policy

The kit puts the gates in project settings (`.claude/settings.json`). That is the right place to start: the team sees them, changes them in a pull request and measures them with evals. It is not enforcement: a person can switch hooks off in local settings, and the gates load only for sessions started in that repository. Rules the company will not negotiate belong in **managed settings**, which take precedence over the command line, local, project and user settings, and whose deny rules no other level can override.

`example.json` is a sample policy for the bonus episode of the course. It is not enforced on the author's machines. Check every key against the Claude Code settings documentation for the version you deploy; the names below are the ones the documentation used in December 2026.

## 1. Pilot in a project

- Install the kit into one repository, run `yarn test:hooks` and the evals.
- Collect the false positives for two weeks (commands people needed and the gates refused) and fix them with a test each.

## 2. Decide what becomes policy

Only rules that must hold on every machine and in every repository, for example:

- no agent reads `.env` files or private keys (`permissions.deny` with absolute globs such as `Read(//**/.env)`; a deny here cannot be overridden by any other level);
- nobody runs Claude Code with permission checks switched off (`"disableBypassPermissionsMode": "disable"`);
- deploys and migrations ask a person first (the gate hooks, installed at a fixed path).

Keep team conventions (fix mode, project-specific rules) in project settings.

Two stronger switches exist and change more than they look:

- `allowManagedHooksOnly`: only the hooks the organization deploys run. Project hooks (the kit's own gates, the framework's entity-migration check) stop running.
- `allowManagedPermissionRulesOnly`: only managed permission rules apply; allow, ask and deny rules in user and project settings are ignored, so people get more prompts.

Turn them on only with that trade-off agreed.

## 3. Install on every machine

- Copy `.claude/hooks/` of the kit (the gates and `lib.sh`) to a fixed path, for example `/Library/Application Support/ClaudeCode/hooks/` on macOS or `/etc/claude-code/hooks/` on Linux, owned by root and not writable by users, and adjust the `command` paths in the policy to match.
- Place the policy file at:
  - macOS: `/Library/Application Support/ClaudeCode/managed-settings.json`
  - Linux and WSL: `/etc/claude-code/managed-settings.json`
  - Windows: `C:\Program Files\ClaudeCode\managed-settings.json`
- On managed fleets use your MDM (macOS configuration profiles, Windows Group Policy) instead of copying files by hand. The gates need `bash` and `jq` on every machine.

## 4. Verify on one machine before the fleet

- Start `claude` in any repository and open `/permissions`: the managed deny rules are listed.
- Ask it to read `.env` (with a fake value in it): the Read tool and `cat .env` are refused, `grep -r` over the folder is refused by the env gate.
- Ask it to run the deploy script: you are asked first.
- Try `claude --dangerously-skip-permissions`: it is refused.

## 5. Tell people, and keep a way back

- Announce the policy and the reason for each rule (a short page, or `companyAnnouncements` in settings).
- Keep the previous policy file; rolling back is replacing the file.
- Re-run the evals after every Claude Code upgrade: a new version can change how tools reach files.
