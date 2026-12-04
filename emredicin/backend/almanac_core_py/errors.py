"""Domain and serialization exception hierarchy for ``almanac_core_py``."""

from __future__ import annotations


class AlmanacError(Exception):
    """Base exception for all MEMORİA core errors."""


class AlmanacValidationError(AlmanacError):
    """Raised when a domain entity invariant or constraint is violated."""


class InvalidColorError(AlmanacValidationError):
    """Raised when a bookmark color does not match ``#RRGGBB``."""

    def __init__(self, value: str) -> None:
        self.invalid_value = value
        super().__init__(f'Invalid HEX color "{value}". Expected format #RRGGBB.')


class InvalidBoundsError(AlmanacValidationError):
    """Raised when a numeric domain value falls outside its allowed range."""

    def __init__(self, field: str, value: int, minimum: int, maximum: int) -> None:
        self.field = field
        self.value = value
        self.minimum = minimum
        self.maximum = maximum
        super().__init__(
            f'Field "{field}" value {value} is out of bounds [{minimum}, {maximum}].'
        )


class SerializationError(AlmanacError):
    """Base exception for Almanac encoding and decoding errors."""


class BinarySerializationError(SerializationError):
    """Raised on invalid ``.almn`` magic header, truncation, bounds, or CRC32 mismatch."""


class JsonSerializationError(SerializationError):
    """Raised on malformed JSON syntax or invalid Almanac JSON v1 schema."""
