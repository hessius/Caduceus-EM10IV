# port/docs — index

Start with [FACTS.md](FACTS.md). Claims are labelled `camera-tested` / `emulator-only` / `analysis/guess`.

| Doc | What it is |
|---|---|
| [FACTS.md](FACTS.md) | Verified addresses, free space, hook sites, section load order — read first |
| [address_map.md](address_map.md), [space_audit.md](space_audit.md), [space_budget.md](space_budget.md), [space_sources.md](space_sources.md) | Full evidence behind FACTS, layout v2 space budget, and space probes |
| [om_emu.md](om_emu.md) | om-emu: version to use, how to update, which camera tests it replaces |
| [v0.5.4_status.md](v0.5.4_status.md) | v0.5.4: what is built, tested and left (start here) |
| [v0.5.4_space.md](v0.5.4_space.md) | v0.5.4: second part of the Section 1 extension (`--sec1-ext2`, +124 KiB), tests, camera check left |
| [load_order_check.md](load_order_check.md) | Section copy order (`1..9`) and section-gate rules |
| [v0.5.2_sec1_ext_probe.md](v0.5.2_sec1_ext_probe.md) | v0.5.2 Section 1 extension: evidence, camera boot probe, how to read it |
| [v0.5.2_camera_checklist.md](v0.5.2_camera_checklist.md) | v0.5.2 camera tests (test1) |
| [v0.5.3_groundwork.md](v0.5.3_groundwork.md) | v0.5.3: reserved values list, instruction check, RAM write test, and what they found |
| [v0.5.2_plan.md](v0.5.2_plan.md), [v0.5.2_buttons.md](v0.5.2_buttons.md), [v0.5.2_rec_delete_actions.md](v0.5.2_rec_delete_actions.md), [v0.5.2_exif_recipe.md](v0.5.2_exif_recipe.md) | v0.5.2 plan (start here) and its research |
| [lv_bloom_jitter.md](lv_bloom_jitter.md) | Live-view jitter with Glow = Bloom (#166): cause, fix, `--lv-bloom` option, camera checklist |
| [v0.5.2_probe_looks.md](v0.5.2_probe_looks.md) | Looks missing from the quick menu (`--art-types`) and black probe looks (mix limit 511): causes, fixes, camera checks |
| [camera_test_automation.md](camera_test_automation.md) | Work order for a separate agent: fewer manual camera test rounds (plan only, nothing built) |
| [architecture.md](architecture.md) | Module layout and data flow |
| [known_issues.md](known_issues.md) | Open and fixed issues |
| [hardware_release_checklist.md](hardware_release_checklist.md) | Camera gate for a release; results go in [test_logs/phase4_hardware.md](test_logs/phase4_hardware.md) |
| [legal_history_scan.md](legal_history_scan.md) | Public-release repository & history audit |
| [crash_log.md](crash_log.md), [photo_borders.md](photo_borders.md), [photo_borders_lv.md](photo_borders_lv.md), [scp_art_tiles.md](scp_art_tiles.md), [exif_name.md](exif_name.md) | v0.5.0 feature specs |
| [xpan_aspect.md](xpan_aspect.md), [xpan_af.md](xpan_af.md), [xpan_liveview.md](xpan_liveview.md), [xpan_labels.md](xpan_labels.md), [xpan_scp_tile.md](xpan_scp_tile.md) | XPan 65:24 & 21:9 specs |
| [art_sidebar_rows.md](art_sidebar_rows.md), [art_sidebar_scroll.md](art_sidebar_scroll.md), [art_sidebar_values.md](art_sidebar_values.md), [cc_quick_menu.md](cc_quick_menu.md), [cc_label_sites.md](cc_label_sites.md) | ART sidebar & Color Creator UI specs |
| [movie_log.md](movie_log.md), [movie_4k_stutter.md](movie_4k_stutter.md), [movie_artcrash.md](movie_artcrash.md), [video_rotation.md](video_rotation.md) | Video feature specs & Diorama movie notes |
| [om3_study.md](om3_study.md) | What to borrow from the OM-3 fork: film simulation and other areas |
| [camera_memory_and_card_loader.md](camera_memory_and_card_loader.md) | Looks in camera memory (#198) and the SD card code loader (#147): what is known on E140, risks, order |
| [settings_probe_camera_test.md](settings_probe_camera_test.md) | Camera test for data in the settings memory (`--settings-probe`, #198): steps, reading the log |
| [base_curve_analysis.md](base_curve_analysis.md), [ir_swap_analysis.md](ir_swap_analysis.md), [tier0_lowest_ss.md](tier0_lowest_ss.md), [tier0_sharp_shading.md](tier0_sharp_shading.md) | Earlier shipped feature specs |
| [lens_correction.md](lens_correction.md) | Lens correction on/off button (`--lens-corr`, works on the camera) |
| [om3_films.md](om3_films.md) | 67 OM-3 film looks converted: contrast, colour mix, sharpness per look (`--look-sharp`), how close, checks |
| [look_hms.md](look_hms.md) | Per-look Highlights / Midtones / Shadows (`--look-hms`, emulator-only) |
| [hue_direction.md](hue_direction.md) | Looks' per-colour hue turned the wrong way up to v0.5.3: fix, starter pack, existing packs |
| [v0.5.3_test2.md](v0.5.3_test2.md) | What is in the combined v0.5.3 test build, how charging is turned on |
| [screenshot.md](screenshot.md) | Screenshot button (`--screenshot`, works on the camera) |
| [small_target_af.md](small_target_af.md) | AF area "Small": one focus point with about half the focus area (`--small-target`, works on the camera) |
| [pro_capture.md](pro_capture.md) | Pro Capture drive modes (`--pro-capture`); Custom Menu A2, Preset MF, Drive Mode Customization (`--menu-a2`) |
| [scp_button.md](scp_button.md) | SCP button: a real Off, Toggle SCP on L-Fn and the arrow buttons, Screenshot on Delete / SCP (`--scp-button`) |
| [high_res.md](high_res.md) | High Res Shot, 80 MP raw files, and Live ND Shooting, ND2 / ND4 / ND8 (`--high-res`) |
| [v0.5.4_look_step_display.md](v0.5.4_look_step_display.md) | Next / Prev Look on ART: why the screens kept the old look, fix, look ISO on ART |
| [v0.5.4_high_res_guard.md](v0.5.4_high_res_guard.md) | High Res: second shot during saving, the guard, what it does not cover, camera steps |
| [v0.5.1_plan.md](v0.5.1_plan.md) | Handoff plan for the next point release |
| [hybrid_shutter_research.md](hybrid_shutter_research.md), [clean_hdmi_em10iv_plan.md](clean_hdmi_em10iv_plan.md) | Open Tier 1 research notes (#123, #126) |
| `test_logs/` | Generated regression/audit logs + the hardware log |

Token tips: read this index, then only the one relevant file. Grep `FACTS.md` by keyword. Release/flash procedures: `agent_release_ops.md`.
