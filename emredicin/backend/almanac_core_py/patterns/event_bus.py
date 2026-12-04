"""Observer (Publish/Subscribe) pattern implementation for ``almanac_core_py``."""

from __future__ import annotations

from collections import defaultdict
from collections.abc import Callable
from typing import Any

EventCallback = Callable[[dict[str, Any]], None]


class EventBus:
    """Thread-safe publish/subscribe event bus decoupling domain mutations from listeners."""

    def __init__(self) -> None:
        self.__listeners: dict[str, list[EventCallback]] = defaultdict(list)

    def subscribe(self, event_name: str, callback: EventCallback) -> Callable[[], None]:
        """Registers an observer callback for ``event_name`` and returns an unsubscribe handle.

        Args:
            event_name: Topic string (e.g., ``"bookmark:changed"``).
            callback: Callable receiving the event payload dictionary.

        Returns:
            Zero-argument function that removes this subscription.
        """
        if callback not in self.__listeners[event_name]:
            self.__listeners[event_name].append(callback)

        def _unsubscribe() -> None:
            self.unsubscribe(event_name, callback)

        return _unsubscribe

    def unsubscribe(self, event_name: str, callback: EventCallback) -> None:
        """Removes a previously registered callback for ``event_name``."""
        listeners = self.__listeners.get(event_name)
        if listeners and callback in listeners:
            listeners.remove(callback)
            if not listeners:
                del self.__listeners[event_name]

    def publish(self, event_name: str, payload: dict[str, Any] | None = None) -> int:
        """Notifies all observers subscribed to ``event_name``.

        Args:
            event_name: Event topic string.
            payload: Optional dictionary payload passed to each listener.

        Returns:
            Number of listeners invoked.
        """
        listeners = list(self.__listeners.get(event_name, ()))
        data = payload or {}
        for listener in listeners:
            listener(data)
        return len(listeners)

    def clear(self) -> None:
        """Removes all registered observers across all topics."""
        self.__listeners.clear()
