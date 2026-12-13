# port/docs — index

Start with [FACTS.md](FACTS.md). Claims are labelled `camera-tested` / `emulator-only` / `analysis/guess`.

| Doc | What it is |
|---|---|
| [FACTS.md](FACTS.md) | Verified addresses, free space, hook sites, section load order — read first |
| [address_map.md](address_map.md), [space_audit.md](space_audit.md) | Full evidence behind FACTS |
| [architecture.md](architecture.md) | Module layout and data flow |
| [known_issues.md](known_issues.md) | Open and fixed issues |
| [hardware_release_checklist.md](hardware_release_checklist.md) | Camera gate for a release; results go in [test_logs/phase4_hardware.md](test_logs/phase4_hardware.md) |
| [v0.3.0_bootloop_analysis.md](v0.3.0_bootloop_analysis.md) | #114 root cause (section load order) and the section-gate fix |
| [v0.3.0_cc_crash_issue.md](v0.3.0_cc_crash_issue.md) | #115 Color Creator capture crash (open; CC disabled in v0.3.0) |
| [base_curve_analysis.md](base_curve_analysis.md), [ir_swap_analysis.md](ir_swap_analysis.md), [tier0_lowest_ss.md](tier0_lowest_ss.md), [art_effects_avenue.md](art_effects_avenue.md) | Feature research notes |
| [cross_port_research.md](cross_port_research.md), [feature_expansion_audit.md](feature_expansion_audit.md), [baseline_notes.md](baseline_notes.md) | Background research |
| `test_logs/` | Generated regression/audit logs + the hardware log |
| `history/` | Superseded plans, roadmaps, experiment write-ups, old checklists — background only, not instructions |
