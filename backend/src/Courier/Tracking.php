<?php
declare(strict_types=1);

namespace Gimt\Courier;

/** What a partner knows about one parcel at this moment. */
final readonly class Tracking
{
    /**
     * @param ?State $state null = nothing the shop has to act on (no news yet, a delay, a code nobody has explained)
     * @param string $code the partner's own code
     * @param string $text the partner's own words, without phone numbers
     * @param ?string $warning what staff should know or do: "The pickup failed: …"
     * @param ?string $eta Y-m-d
     * @param list<array{code: string, text: string, location: string, at: string, state: ?State}> $events at = Y-m-d H:i:s, India time
     */
    public function __construct(
        public ?State $state,
        public string $code,
        public string $text,
        public ?string $warning = null,
        public ?string $eta = null,
        public ?string $trackingUrl = null,
        public array $events = [],
    ) {
    }
}
