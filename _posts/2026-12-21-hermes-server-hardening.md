---
layout: post
title: "How I hardened my server before Hermes 1.0 shipped, and what the release made me rethink"
date: 2026-12-21 12:00:00 +0100
description: Part 1 of a series on self-hosting Hermes Agent on a VPS. How I hardened an Ubuntu 24.04 LTS server (SSH keys, firewalls, fail2ban) before installing the agent, and what the Hermes 1.0 release and three pre-1.0 security fixes made me rethink.
tags: self-hosting security linux ssh docker hermes-agent
categories: engineering
giscus_comments: false
related_posts: false
toc:
  beginning: true
---

_Part 1 of a series on self-hosting Hermes Agent on a VPS._

A few weeks ago my feeds were full of AI agents. Grok, OpenAI's Dots, Claude Duet and Meta's Muse had all launched one, and I wanted to try them. At the time, the only one I could actually use from Spain was Grok.

So I started looking at open source instead. If I can read the code, I can see how the agent works inside and not only what it does. That left me with two projects, OpenClaw and **Hermes Agent** from Nous Research, and Hermes looked like the better fit for me. It lives on a server, talks to me over Telegram, and can run shell commands, edit files and call tools.

Two things changed how I looked at it. One was a few videos about Hermes (they're in the sources at the end). The other was Ciber Reto Integra, a cybersecurity competition I took part in back in November. It's an initiative of Fundación Integra, run by the TRUST Lab at the Universidad Politécnica de Cartagena (UPCT). I may write about it in a separate post. After both, the question I kept coming back to was what an agent like this can actually touch. Once it can run shell commands on a server, that question comes first.

That's where this series comes from. Before installing anything, I wanted to defend against the well-known attacks, and also against the ones that are harder to imagine. This first part covers the server, what I did to it and what the Hermes 1.0 release made me rethink. Nous Research took Hermes out of beta with version 1.0 on 8 December 2026, the same day I finished the hardening.

## The plan before installing Hermes

My laptop holds the project repo and talks to the server over **SSH**, with a key and nothing else. The server is a small VPS running **Ubuntu 24.04 LTS**, with a non-root user and every inbound port closed except SSH. Hermes runs there as a normal service, and the commands it runs go into a Docker container. The only traffic it needs is outbound: to the model provider and to Telegram. The server does no inference. It just orchestrates.

A few decisions came out of that plan:

- Plain Ubuntu, not the one-click template. My host offers Hermes preinstalled, but the template runs Hermes inside a container. That makes it harder to give the agent its own Docker sandbox later.
- An LTS release. 24.04 gets standard security updates until 2029, longer than I'm paying for the server.
- A data centre close to home, in the EU.
- No microVM sandbox. Docker has a newer sandbox based on small virtual machines. It needs KVM, and when you are already inside a VM that means nested virtualization. My host disables it on VPS plans. A VPS is already someone else's virtual machine, so the stronger sandbox was off the table before I started. Ordinary containers it is.

## The key existed before the server

Bots start guessing passwords on any new public server within minutes of it going live. So I created the SSH key on my laptop before buying anything. It has a long random passphrase, which I generated and stored first, and I pasted the public half into the purchase form.

That way the server trusted the key from its first boot. The root password was only ever a backup.

I also checked that the key refuses to load with an empty passphrase. A tiny test, but it turns "I think it's protected" into "I saw it refuse".

What a key protects against: password guessing and reused passwords. What it doesn't: a stolen laptop with the key already unlocked. That is what the passphrase is for.

## Extras I didn't install

{% include figure.liquid loading="eager" path="assets/img/blog/hermes-server-hardening/checkout-ssh-key-and-extras.png" class="img-fluid rounded z-depth-1" zoomable=true alt="The VPS setup form with a field for the SSH public key and the malware scanner and Docker Manager boxes left unticked" %}

The purchase page offered three extras. I declined all of them.

- A malware scanner. It's built for websites, runs as root and reports to a third party. That's more privileged code I would have to trust, on a server that hosts no website.
- A Docker manager. It installs Docker the classic way, with a root daemon. I want to try **rootless Docker** first, and that comes in part 3.
- A free domain. I'm not publishing any service, it renews at full price, and it puts my details in a registry.

## Building the hardening script

I put together a hardening script, and before running it I read every line. It:

- updated the system,
- installed a firewall, **fail2ban** and automatic security updates,
- set my local time zone, so scheduled jobs run when I expect,
- created a non-root user with sudo and gave it my key,
- opened only SSH in the firewall.

It did _not_ turn off root login or password login. That was on purpose. If the new user didn't work and the script had already locked root out, I would have locked myself out too.

## Three terminals

I kept three terminals open so that if I locked myself out of SSH, the first root session was still there to fix it.

{% comment %}TODO image: VS Code with the three terminals (new user running sudo whoami, root getting Permission denied (publickey)). Blur IP, host and user.{% endcomment %}

Terminal 1 is logged in as root and stays open the whole time. In terminal 2, I logged in as the new user and checked that sudo worked. Only then did I turn off root login and password login. In terminal 3, the new user still got in, and root got `Permission denied (publickey)`.

It means the server didn't even offer a password prompt. Now the server only accepts key logins.

Then I checked the effective configuration instead of the file. `sshd -T` prints the settings the SSH daemon will actually use. A typo, a duplicated line or an included file can't hide there.

## Two firewalls on purpose

{% include figure.liquid loading="lazy" path="assets/img/blog/hermes-server-hardening/panel-firewall-ssh-only.png" class="img-fluid rounded z-depth-1" zoomable=true alt="The hosting panel firewall with two rules, accept SSH on port 22 and drop everything else" %}

There is a firewall on the server and a second one in the hosting panel, at the network level. Both let SSH in and drop everything else.

Two layers because they fail in different ways. If a package I install later opens a port on the server, or I break the server's firewall rules myself, the outer one still drops the traffic.

Hermes needs no open ports at all. Telegram and the model provider are outbound connections that the agent starts. In November, Brandefense's Odin research team reported 87 Hermes servers with their agent folders open to anyone over HTTP. On more than half of them the files showed unattended jobs, and some leaked API keys and bot tokens, with older keys still sitting in upgrade snapshots.

What firewalls don't protect against is anything going _out_. If the agent reads a malicious web page and decides to send my keys somewhere, it uses an outbound connection that the firewall happily allows. The firewall can't stop that. The agent's own settings have to, and that comes in a later part.

## Snapshots that expire

{% include figure.liquid loading="lazy" path="assets/img/blog/hermes-server-hardening/panel-snapshot-expiry.png" class="img-fluid rounded z-depth-1" zoomable=true alt="The hosting panel snapshot list with one snapshot created on 8 December that expires the next day" %}

My plan said "take a snapshot after each phase". Then I found that my plan's snapshots have a single slot, no name, and expire after about a day. Weekly backups are a separate thing.

So the rule changed. A snapshot is not an archive. It's something I take right before a risky step, so I can undo that step.

## Small things I ran into

- I pasted a block of commands that started with `sudo`. The first one asked for my sudo password, and the password prompt swallowed the next line I had pasted, so that command never ran. Running `sudo -v` first asks for the password once, and then the block pastes cleanly.
- Every time I log in, Ubuntu's welcome message offers an upgrade to the next release, 26.04. I'm ignoring it on purpose and staying on the LTS release I picked for the plan.
- My host's control panel has an AI assistant you can type to. Whatever goes in there ends up on the host's systems, so passwords, keys and server details never go in it.
- When I log in, the server prints a line like "Last login from" with an IP address. That's useful to me, but it shouldn't end up in my notes or in a public repo, so I take it out before saving anything.

## Updates and a reboot

With the SSH settings in place, I installed the pending updates and a new kernel, rebooted, and confirmed every setting survived the reboot.

## What 1.0 made me rethink

Nous Research released Hermes 1.0.0 on 8 December 2026, the day I finished the hardening. Since I hadn't installed it yet, I get to start directly on 1.0. But part of my plan was already out of date.

These come from the official [v1.0.0 release notes](https://github.com/NousResearch/hermes-agent/releases/tag/v1.0.0) on GitHub. I went through them and kept the ones that touch security or how I plan to use Hermes.

- Setup asks one question, and the free model needs no account or key. Convenient, and it means my setup notes need rewriting.
- Subagents no longer stop at a fixed number of steps. A setting, `delegation.max_iterations`, brings the limit back. My API key has a hard spending cap of $10 a month, so an unbounded loop is a cost problem before it's a security one. I'll set it.
- New installs start Hermes in the background at login. You can opt out. The whole point is to keep the agent on the server, not on the laptop that has all my files, so that stays off.
- MCP servers marked untrusted need approval even for "read-only" tools. I like this one. "Read-only" is a claim a tool makes about itself.
- Turns the agent starts on its own can't merge, release or push to main. That changes how I'll design backups.
- The approval gate catches more wrapped, quoted and encoded commands. Good. Still pattern matching, though.
- A remote agent can drive your computer if you allow it. Off by default. It stays off.
- The built-in browser can fill saved logins from password managers. I won't connect it.

_Since 1.0 came out, Nous Research has already shipped several small fix releases, up to 1.0.8 at the time I'm publishing this. They're all on the [releases page](https://github.com/NousResearch/hermes-agent/releases) of the Hermes Agent repo. Everything above is about 1.0.0._

## Three bugs I read about before installing

Before installing anything, I went through the security advisories from the months before 1.0. Three of them stood out, because each one got around something I was planning to rely on. All three were fixed in 0.2x releases, so 1.0 already includes the fixes.

1. Anyone allowed to chat with the bot could run commands on the server. A chat command for adding a "goal gate" ran a shell command directly on the machine, outside the sandbox. Fixed in 0.21.1, where only admins can use it.
2. Code inside the sandbox could change the agent's own settings. With a Docker or SSH backend, code in the sandbox could write to a file that the agent then loaded on its own machine. That was enough to run code outside the sandbox. Fixed in 0.23.2.
3. Another web page on the same computer could take over the dashboard. The dashboard was too relaxed about which pages could talk to it, so a page served from another port could read its session token and run commands. Fixed in 0.22.7.

In none of the three did the sandbox itself break. What broke was the code around it, the chat that sends it work, the code that reads what comes out of it and the dashboard that controls it. The official security docs say the same thing in their own words. Approvals and deny lists help, but the real protection is the Linux user the agent runs as and an isolated backend.

So I changed three things in my plan:

- I'll try rootless Docker first. Being in the `docker` group is effectively root on the host, so a rootless setup limits the damage if something gets out.
- Weekly updates go into the routine, so they don't depend on me remembering.
- Which Linux user runs the agent now matters more to me than any setting inside Hermes.

## Considerations for part 2

Right now the server has one normal user. It's my admin account, and it's also the account the agent would run as.

A program has the powers of the user that runs it. If the agent shares a home folder with my admin account, a compromised agent could add a line to my shell startup files that records my sudo password the next time I type it. The Docker backend only isolates the commands the agent runs. MCP servers, plugins, hooks and skills run in the main Hermes process, as that user.

So I'm considering a split: an admin user with sudo, and an agent user without it. I haven't decided yet. Even if I do it, it doesn't protect the agent's own API keys. Spending limits, API keys with only the permissions they need and rotation stay necessary.

The same logic applies inside Hermes. Each profile has its own config and keys, but the docs are clear that agents are not sandboxes. Two profiles under the same Linux user can reach each other's files. A web-reading agent and anything that controls my home, like Home Assistant, will never share a user.

Part 2 is the install, and that decision.

## Sources

Official:

- [Hermes Agent on GitHub](https://github.com/NousResearch/hermes-agent)
- [Hermes Agent v1.0.0 release](https://github.com/NousResearch/hermes-agent/releases/tag/v1.0.0)
- [Hermes security docs](https://hermes-agent.nousresearch.com/docs/user-guide/security)
- [Hermes profiles docs](https://hermes-agent.nousresearch.com/docs/user-guide/profiles)
- [Advisory, gateway `/goal gate`](https://github.com/NousResearch/hermes-agent/security/advisories/GHSA-8hwc-9vw4-p6q9)
- [Advisory, environment file from the terminal backend](https://github.com/NousResearch/hermes-agent/security/advisories/GHSA-p22p-9ph6-gmrh)
- [Docker Sandboxes, install requirements](https://docs.docker.com/ai/sandboxes/install/)
- [Hostinger, nested virtualization on VPS](https://www.hostinger.com/support/10429687-is-nested-virtualization-supported-in-hostinger/)

Guides and write-ups:

- [Hostinger, Seguridad de Hermes Agent](https://www.hostinger.com/es/tutoriales/seguridad-hermes-agent/)
- [NetworkChuck, Hermes video](https://www.youtube.com/watch?v=QQEgIo4Juxg)
- [Tech With Tim, Hermes full course](https://www.youtube.com/watch?v=mTYxpIRK7xA)
- [NeuralTrust, Hermes Agent security, risks and CVEs](https://neuraltrust.ai/blog/hermes-agent-security)
- [The New Stack, where agent platforms draw the security boundary](https://thenewstack.io/ai-agent-security-boundaries/)
- [Brandefense, unattended Hermes servers exposed](https://brandefense.io/odin-research/reports/unattended-ai-agents-exposed/)
- [Brandefense, Odin report 16 (PDF)](https://brandefense.io/wp-content/uploads/odin-research/16/Odin-Report-16-Public-Edition-v1.1.pdf)
- [OpenCVE, list of Hermes Agent CVEs](https://app.opencve.io/cve/?product=hermes-agent&vendor=nousresearch) (includes the dashboard one, CVE-2026-140425)
