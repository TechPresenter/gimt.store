<?php
declare(strict_types=1);

namespace Gimt\Admin\Email;

final class Output
{
    /** Designs and plans on their way to the editor: settings without a field are {} there, not the [] of an empty PHP array. */
    public static function doc(array $doc): array
    {
        foreach ($doc as $key => $value) {
            if (is_array($value)) {
                $doc[$key] = $value === [] && $key === 'settings' ? (object) [] : self::doc($value);
            }
        }
        return $doc;
    }
}
