---
layout: default
title: Administer remotely
parent: Practices
nav_order: 9
---

# Administer remotely

Your laptop may disconnect before a build finishes on a Mac. Give the job a session you can find again. First [check the exact checkout and build tools](/skills/fleet-readiness/).

## Try it

```text
Use Roundhouse on the approved Mac. Check its identity, directory
and revision. Start the agreed build in a named tmux session.
Give me the session name, log and exit-status paths and the command
to reconnect. No deployment. Stop if any prerequisite is missing.
```

## The run

[Remote Mac](/skills/remote-mac/) checks the configured connection and login shell. Keep the destination, full command, directory and session name together. If identity or connectivity fails, use [SSH Doctor](/skills/ssh-doctor/) before starting the job.

## What happens

After a disconnect, resume from the same channel.

```text
Reconnect to the verified build session. Read its log and final
status. Don’t start another build. Report missing evidence.
```

## What to verify

A session can exist after a command fails. Look for the exit status and expected output from the original job. If it vanished without recording either, the result is unknown.

## Next

[Place a test on another machine](/what-it-does/run-work-on-another-machine/) or [check the transport](/integrations/tailscale-ssh/).
