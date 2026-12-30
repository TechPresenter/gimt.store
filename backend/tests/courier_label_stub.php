<?php
declare(strict_types=1);

/** php -S: a partner's storage with labels. /label.pdf is one, everything else is a web page. */
if ($_SERVER['REQUEST_URI'] === '/label.pdf') {
    header('Content-Type: application/pdf');
    echo "%PDF-1.4\n% label\n%%EOF\n";
} else {
    echo '<html><body>Please log in</body></html>';
}
