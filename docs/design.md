# Comparing two game branches

The first decision is which build to play. The second is which changes to keep. The comparison uses the same branch colors on the games, the input replay and the merge table. The selected names and colors follow the side you put them on.

## Reference screens

| Reference | What informed Playfork |
| --- | --- |
| [Cursor 2.0 editor](https://cursor.com/changelog/2-0) and [Cursor’s workspace on Mobbin](https://mobbin.com/screens/f0a13a3b-8964-4423-abf4-a0cadb179454?utm_source=chatgpt&utm_medium=ai-assistant&utm_source_platform=mcp) | A quiet navigation column and a brighter work area. Playfork puts Compare, History and Reviews in the sidebar and keeps the games in the center. When the sidebar closes, those actions move above the games. |
| [Framer’s branching update](https://www.framer.com/updates/branching-update) | A short, searchable list of branches with contextual actions. Select a branch in Playfork for Left, Right and Fork. |
| [GitHub’s pull request review guide](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/reviewing-changes-in-pull-requests/reviewing-proposed-changes-in-a-pull-request) and [repository navigation on Mobbin](https://mobbin.com/screens/eb08a061-a0a6-4f46-8458-20f66d62222b?utm_source=chatgpt&utm_medium=ai-assistant&utm_source_platform=mcp) | Keep the action beside the item under review. Playfork puts comments on a specific branch revision and Resolve on a specific setting. |

## How to read the comparison

The commit above the two pictures is their Git merge base. The lines connect it to the selected versions. History shows intermediate commits and complete parent relationships within the loaded history window.

For each annotated setting, the table compares both versions with that base. In Slipstream, the speed changed twice. The wing changed only on A and nitro only on B. The two checkmarks show what can carry over at the setting level. Git still checks the files when you start the merge.

On narrow screens, the setting name appears over each value. The full merge review still opens from the header. The appearance switch is also available in the command menu.

The application ships its own markup, game art and styles. These links point to the reference screens on their original sites.
