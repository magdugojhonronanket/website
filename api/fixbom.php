<?php
header('Content-Type: text/html; charset=utf-8');
foreach (glob(__DIR__ . '/*.php') as $file) {
    $name = basename($file);
    if ($name === basename(__FILE__)) continue;

    $c = file_get_contents($file);
    $pos = strpos($c, '<?php');

    echo "<b>$name</b>: first bytes = " . bin2hex(substr($c, 0, 8));

    if ($pos === false) {
        echo " (WALAY &lt;?php sa file!)<br>";
        continue;
    }
    if ($pos > 0) {
        // tangtangon ang tanang naa sa wala pa ang unang <?php
        file_put_contents($file, substr($c, $pos));
        echo " -> FIXED, gi-tangtang ang $pos ka bytes<br>";
    } else {
        echo " -> OK<br>";
    }
}