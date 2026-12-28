# port/docs — index

Start with [FACTS.md](FACTS.md). Claims are labelled `camera-tested` / `emulator-only` / `analysis/guess`.

| Doc | What it is |
|---|---|
| [FACTS.md](FACTS.md) | Verified addresses, free space, hook sites, section load order — read first |
| [address_map.md](address_map.md), [space_audit.md](space_audit.md), [space_budget.md](space_budget.md), [space_sources.md](space_sources.md) | Full evidence behind FACTS, layout v2 space budget, and space probes |
| [load_order_check.md](load_order_check.md) | Section copy order (`1..9`) and section-gate rules |
| [v0.5.2_sec1_ext_probe.md](v0.5.2_sec1_ext_probe.md) | v0.5.2 Section 1 extension: evidence, camera boot probe, how to read it |
| [v0.5.2_camera_checklist.md](v0.5.2_camera_checklist.md) | v0.5.2 camera tests (test1) |
| [v0.5.2_plan.md](v0.5.2_plan.md), [v0.5.2_buttons.md](v0.5.2_buttons.md), [v0.5.2_rec_delete_actions.md](v0.5.2_rec_delete_actions.md), [v0.5.2_exif_recipe.md](v0.5.2_exif_recipe.md) | v0.5.2 plan (start here) and its research |
| [lv_bloom_jitter.md](lv_bloom_jitter.md) | Live-view jitter with Glow = Bloom (#166): cause, fix, `--lv-bloom` option, camera checklist |
| [architecture.md](architecture.md) | Module layout and data flow |
| [known_issues.md](known_issues.md) | Open and fixed issues |
| [hardware_release_checklist.md](hardware_release_checklist.md) | Camera gate for a release; results go in [test_logs/phase4_hardware.md](test_logs/phase4_hardware.md) |
| [legal_history_scan.md](legal_history_scan.md) | Public-release repository & history audit |
| [crash_log.md](crash_log.md), [photo_borders.md](photo_borders.md), [photo_borders_lv.md](photo_borders_lv.md), [scp_art_tiles.md](scp_art_tiles.md), [exif_name.md](exif_name.md) | v0.5.0 feature specs |
| [xpan_aspect.md](xpan_aspect.md), [xpan_af.md](xpan_af.md), [xpan_liveview.md](xpan_liveview.md), [xpan_labels.md](xpan_labels.md), [xpan_scp_tile.md](xpan_scp_tile.md) | XPan 65:24 & 21:9 specs |
| [art_sidebar_rows.md](art_sidebar_rows.md), [art_sidebar_scroll.md](art_sidebar_scroll.md), [art_sidebar_values.md](art_sidebar_values.md), [cc_quick_menu.md](cc_quick_menu.md), [cc_label_sites.md](cc_label_sites.md) | ART sidebar & Color Creator UI specs |
| [movie_log.md](movie_log.md), [movie_4k_stutter.md](movie_4k_stutter.md), [movie_artcrash.md](movie_artcrash.md), [video_rotation.md](video_rotation.md) | Video feature specs & Diorama movie notes |
| [base_curve_analysis.md](base_curve_analysis.md), [ir_swap_analysis.md](ir_swap_analysis.md), [tier0_lowest_ss.md](tier0_lowest_ss.md), [tier0_sharp_shading.md](tier0_sharp_shading.md) | Earlier shipped feature specs |
| [lens_correction.md](lens_correction.md) | Lens correction on/off button (`--lens-corr`, works on the camera) |
| [scp_button.md](scp_button.md) | "SCP" as a button function, Screenshot on Delete and SCP (**not camera-tested**) |
| [screenshot.md](screenshot.md) | Screenshot button (`--screenshot`, works on the camera) |
| [small_target_af.md](small_target_af.md) | AF area "Small": one focus point with about half the focus area (`--small-target`, works on the camera) |
| [v0.9.0_checklist.md](v0.9.0_checklist.md) | **v0.9.0**: High Res Shot, Live ND Shooting, SCP and Screenshot buttons; flashing and camera test |
| [high_res.md](high_res.md), [v0.9.0A_checklist.md](v0.9.0A_checklist.md), [v0.9.0C_checklist.md](v0.9.0C_checklist.md) | High Res Shot, 80 MP raw files (0.9.0A, first files from the camera 2026-12-27, more tests open), and Live ND Shooting, ND2, ND4, ND8 (from 0.9.0B, menus since 0.9.0C; ND8 and the menus work on the camera) |
| [pro_capture.md](pro_capture.md), [v0.8.0B_checklist.md](v0.8.0B_checklist.md) | v0.8.0B: the camera's own Pro Capture as drive modes, Custom Menu A1 / A2 with Drive Mode Customization (**not camera-tested**) |
| [v0.8.0_checklist.md](v0.8.0_checklist.md) | **v0.8.0**: Pro Capture drive modes, Custom Menu A1 / A2, PreMF; flashing and camera test |
| [v0.8.0C_checklist.md](v0.8.0C_checklist.md) | 0.8.0C: PreMF picture and help line |
| [v0.8.0-test_checklist.md](v0.8.0-test_checklist.md) | unpublished test build "0.8.0": Pro Capture High / Low as drive modes and buttons, Zero Lag switch (flashed 2026-12-27; High works with both methods, other steps open) |
| [v0.7.1_checklist.md](v0.7.1_checklist.md) | **v0.7.1**: v0.6.0 plus Pre-Capture, also with looks; flashing and camera test (works on the camera; single steps open) |
| [v0.7.0_checklist.md](v0.7.0_checklist.md) | v0.7.0: replaced by v0.7.1 (live view stalls with a look on) |
| [precap_re.md](precap_re.md) | Our own capture engine of v0.7.0 to v0.8.0 (removed in v0.8.0B): how it worked, causes of earlier faults. Test builds: [0.7.0I](v0.7.0I-precap_checklist.md), [J](v0.7.0J-precap_checklist.md), [K](v0.7.0K-precap_checklist.md), [L](v0.7.0L-precap_checklist.md) |
| [v0.6.0_checklist.md](v0.6.0_checklist.md) | **v0.6.0**: AF area Small and the faster Screenshot in one build; flashing and camera test (works on the camera; single steps open) |
| [v0.5.2-test-buttons_checklist.md](v0.5.2-test-buttons_checklist.md) | Camera test of both buttons: Lens Corr. works, Screenshot failed |
| [v0.5.2-test-buttons2_checklist.md](v0.5.2-test-buttons2_checklist.md) | Camera test with the Screenshot fix (main steps confirmed) |
| [v0.5.2-rc1-buttons_checklist.md](v0.5.2-rc1-buttons_checklist.md) | Flashing and camera test of v0.5.2-rc1 with both buttons (flashed, works so far; single steps open) |
| [v0.5.2-rc2-buttons_checklist.md](v0.5.2-rc2-buttons_checklist.md), [-buttons2](v0.5.2-rc2-buttons2_checklist.md), [-buttons3](v0.5.2-rc2-buttons3_checklist.md) | v0.5.2-rc2 with the Screenshot fix, the faster Screenshot, and SAVING at once (camera results inside) |
| [v0.5.1_plan.md](v0.5.1_plan.md) | Handoff plan for the next point release |
| [hybrid_shutter_research.md](hybrid_shutter_research.md), [clean_hdmi_em10iv_plan.md](clean_hdmi_em10iv_plan.md) | Open Tier 1 research notes (#123, #126) |
| `test_logs/` | Generated regression/audit logs + the hardware log |

Token tips: read this index, then only the one relevant file. Grep `FACTS.md` by keyword. Release/flash procedures: `agent_release_ops.md`.
