"""Command pattern (Undo/Redo stack capped at ``max_depth``) for reversible Almanac edits."""

from __future__ import annotations

from abc import ABC, abstractmethod
from collections.abc import Callable

from ..domain.items import ReminderBookmark
from ..domain.models import PageModel, PageSnapshot
from ..regex.processor import TextProcessor

MutationCallback = Callable[[PageModel, bool], None]


class ICommand(ABC):
    """Abstract command interface supporting deterministic ``execute()`` and ``undo()``."""

    @property
    @abstractmethod
    def name(self) -> str:
        """Human-readable command identifier."""

    @abstractmethod
    def execute(self) -> None:
        """Applies the command mutation."""

    @abstractmethod
    def undo(self) -> None:
        """Reverts the command mutation."""


class CommandManager:
    """Undo/Redo history manager enforcing a bounded command stack (default max 50)."""

    def __init__(
        self,
        max_depth: int = 50,
        on_change: Callable[[bool, bool], None] | None = None,
    ) -> None:
        self.__max_depth = max(1, max_depth)
        self.__undo_stack: list[ICommand] = []
        self.__redo_stack: list[ICommand] = []
        self.__on_change = on_change

    @property
    def can_undo(self) -> bool:
        return len(self.__undo_stack) > 0

    @property
    def can_redo(self) -> bool:
        return len(self.__redo_stack) > 0

    @property
    def undo_depth(self) -> int:
        return len(self.__undo_stack)

    @property
    def redo_depth(self) -> int:
        return len(self.__redo_stack)

    def execute(self, command: ICommand) -> None:
        """Executes ``command``, records it on the undo stack, and clears the redo stack."""
        command.execute()
        self.__undo_stack.append(command)
        if len(self.__undo_stack) > self.__max_depth:
            self.__undo_stack.pop(0)
        self.__redo_stack.clear()
        self.__notify()

    def undo(self) -> bool:
        """Reverts the most recent command if available."""
        if not self.__undo_stack:
            return False
        cmd = self.__undo_stack.pop()
        cmd.undo()
        self.__redo_stack.append(cmd)
        self.__notify()
        return True

    def redo(self) -> bool:
        """Re-applies the most recently undone command if available."""
        if not self.__redo_stack:
            return False
        cmd = self.__redo_stack.pop()
        cmd.execute()
        self.__undo_stack.append(cmd)
        self.__notify()
        return True

    def clear(self) -> None:
        """Clears both undo and redo stacks."""
        self.__undo_stack.clear()
        self.__redo_stack.clear()
        self.__notify()

    def __notify(self) -> None:
        if self.__on_change is not None:
            self.__on_change(self.can_undo, self.can_redo)


class UpdatePageNoteCommand(ICommand):
    """Reversible command updating a page's title and note body."""

    def __init__(
        self,
        page: PageModel,
        new_title: str,
        new_body: str,
        on_mutated: MutationCallback | None = None,
    ) -> None:
        self.__page = page
        self.__before: PageSnapshot = page.to_snapshot()
        self.__new_title = new_title
        self.__new_body = new_body
        self.__on_mutated = on_mutated

    @property
    def name(self) -> str:
        return "UpdatePageNote"

    def execute(self) -> None:
        self.__page.update_note(self.__new_title, self.__new_body)
        if self.__on_mutated:
            self.__on_mutated(self.__page, False)

    def undo(self) -> None:
        self.__page.apply_snapshot(self.__before)
        if self.__on_mutated:
            self.__on_mutated(self.__page, False)


class SetBookmarkCommand(ICommand):
    """Reversible command attaching, updating, or removing a ``ReminderBookmark``."""

    def __init__(
        self,
        page: PageModel,
        bookmark: ReminderBookmark | None,
        on_mutated: MutationCallback | None = None,
    ) -> None:
        self.__page = page
        self.__before: PageSnapshot = page.to_snapshot()
        self.__next_bookmark = bookmark.clone() if bookmark is not None else None
        self.__on_mutated = on_mutated

    @property
    def name(self) -> str:
        return "SetBookmark"

    def execute(self) -> None:
        self.__page.set_bookmark(self.__next_bookmark)
        if self.__on_mutated:
            self.__on_mutated(self.__page, True)

    def undo(self) -> None:
        self.__page.apply_snapshot(self.__before)
        if self.__on_mutated:
            self.__on_mutated(self.__page, True)


class ToggleChecklistCommand(ICommand):
    """Reversible command toggling a ``[ ]`` / ``[x]`` line inside a page's note text."""

    def __init__(
        self,
        page: PageModel,
        line_index: int,
        on_mutated: MutationCallback | None = None,
    ) -> None:
        self.__page = page
        self.__before: PageSnapshot = page.to_snapshot()
        self.__line_index = line_index
        self.__on_mutated = on_mutated

    @property
    def name(self) -> str:
        return "ToggleChecklist"

    def execute(self) -> None:
        toggled = TextProcessor.toggle_checklist_line(self.__before.body, self.__line_index)
        self.__page.update_note(self.__before.title, toggled)
        if self.__on_mutated:
            self.__on_mutated(self.__page, False)

    def undo(self) -> None:
        self.__page.apply_snapshot(self.__before)
        if self.__on_mutated:
            self.__on_mutated(self.__page, False)
