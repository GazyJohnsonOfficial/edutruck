import 'package:flutter/material.dart';
import '../ui/theme.dart';

class FloatingObsidianDock extends StatelessWidget {
  final int activeIndex;
  final int unreadInbox;
  final List<String>? labels;
  final ValueChanged<int> onSelect;

  const FloatingObsidianDock({
    super.key,
    required this.activeIndex,
    required this.unreadInbox,
    this.labels,
    required this.onSelect,
  });

  @override
  Widget build(BuildContext context) {
    final l = labels ?? const ['Home', 'School', 'Fees', 'Inbox', 'Account'];
    final items = [
      (icon: Icons.home_rounded, label: l[0]),
      (icon: Icons.school_rounded, label: l[1]),
      (icon: Icons.credit_card_rounded, label: l[2]),
      (icon: Icons.inbox_rounded, label: l[3]),
      (icon: Icons.person_rounded, label: l[4]),
    ];

    return SafeArea(
      top: false,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(14, 0, 14, 12),
        child: Container(
          padding: const EdgeInsets.all(6),
          decoration: BoxDecoration(
            color: EduColors.obsidian.withValues(alpha: 0.96),
            borderRadius: BorderRadius.circular(999),
            boxShadow: [
              BoxShadow(
                color: Colors.black.withValues(alpha: 0.22),
                blurRadius: 20,
                offset: const Offset(0, 8),
              ),
            ],
          ),
          child: Row(
            children: List.generate(items.length, (i) {
              final active = i == activeIndex;
              final item = items[i];
              return Expanded(
                child: InkWell(
                  borderRadius: BorderRadius.circular(999),
                  onTap: () => onSelect(i),
                  child: AnimatedContainer(
                    duration: const Duration(milliseconds: 180),
                    curve: Curves.easeOutCubic,
                    height: 50,
                    decoration: BoxDecoration(
                      color: active ? EduColors.cobalt : Colors.transparent,
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Stack(
                          clipBehavior: Clip.none,
                          children: [
                            Icon(
                              item.icon,
                              size: 20,
                              color: active ? Colors.white : Colors.white70,
                            ),
                            if (i == 3 && unreadInbox > 0)
                              Positioned(
                                right: -3,
                                top: -2,
                                child: Container(
                                  width: 8,
                                  height: 8,
                                  decoration: const BoxDecoration(
                                    color: EduColors.heritageGold,
                                    shape: BoxShape.circle,
                                  ),
                                ),
                              ),
                          ],
                        ),
                        const SizedBox(height: 2),
                        Text(
                          item.label,
                          style: TextStyle(
                            fontSize: 10,
                            fontWeight: FontWeight.w600,
                            color: active ? Colors.white : Colors.white70,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              );
            }),
          ),
        ),
      ),
    );
  }
}
