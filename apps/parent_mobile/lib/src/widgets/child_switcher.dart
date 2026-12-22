import 'package:flutter/material.dart';
import '../models/parent_models.dart';
import '../ui/theme.dart';

class ChildSwitcherBar extends StatelessWidget {
  final List<ParentChild> children;
  final String? selectedId;
  final bool allowAll;
  final ValueChanged<String?> onSelect;

  const ChildSwitcherBar({
    super.key,
    required this.children,
    required this.selectedId,
    required this.onSelect,
    this.allowAll = true,
  });

  @override
  Widget build(BuildContext context) {
    if (children.isEmpty) return const SizedBox.shrink();

    return SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      child: Row(
        children: [
          if (allowAll && children.length > 1)
            Padding(
              padding: const EdgeInsets.only(right: 8),
              child: _PillButton(
                active: selectedId == null,
                onTap: () => onSelect(null),
                leading: CircleAvatar(
                  radius: 13,
                  backgroundColor: selectedId == null
                      ? Colors.white24
                      : const Color(0xFFF1F5F9),
                  child: Icon(
                    Icons.people_alt_rounded,
                    size: 14,
                    color: selectedId == null ? Colors.white : EduColors.slate600,
                  ),
                ),
                title: 'All',
              ),
            ),
          ...children.asMap().entries.map((entry) {
            final idx = entry.key;
            final child = entry.value;
            final active = selectedId == child.id ||
                (!allowAll && selectedId == null && idx == 0) ||
                children.length == 1;
            final first = child.fullName.split(' ').first;
            return Padding(
              padding: const EdgeInsets.only(right: 8),
              child: _PillButton(
                active: active,
                onTap: () => onSelect(child.id),
                leading: CircleAvatar(
                  radius: 15,
                  backgroundColor: idx.isEven ? EduColors.heritageGold : EduColors.periwinkle,
                  child: Text(
                    child.initials,
                    style: const TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.w800,
                      color: EduColors.obsidian,
                    ),
                  ),
                ),
                title: first,
                subtitle: child.className,
              ),
            );
          }),
        ],
      ),
    );
  }
}

class _PillButton extends StatelessWidget {
  final bool active;
  final VoidCallback onTap;
  final Widget leading;
  final String title;
  final String? subtitle;

  const _PillButton({
    required this.active,
    required this.onTap,
    required this.leading,
    required this.title,
    this.subtitle,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(999),
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 160),
        padding: EdgeInsets.fromLTRB(6, 5, subtitle != null ? 14 : 16, 5),
        decoration: BoxDecoration(
          color: active ? EduColors.obsidian : Colors.white,
          borderRadius: BorderRadius.circular(999),
          border: Border.all(
            color: active ? EduColors.obsidian : EduColors.border,
          ),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            leading,
            const SizedBox(width: 8),
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  title,
                  style: TextStyle(
                    fontSize: 12.5,
                    fontWeight: FontWeight.w700,
                    color: active ? Colors.white : EduColors.obsidian,
                  ),
                ),
                if (subtitle != null)
                  Text(
                    subtitle!,
                    style: TextStyle(
                      fontSize: 10,
                      color: active ? Colors.white70 : EduColors.slate500,
                    ),
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
