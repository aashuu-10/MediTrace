# add_reports.ps1 - adds suspect reports for the regulator hotspot view
$ErrorActionPreference = "Continue"
$base = "http://127.0.0.1:8000"

# Find the manifest files anywhere inside the MediTrace folder
$files = Get-ChildItem -Path "C:\Users\aaayu\OneDrive\Desktop\MediTrace" -Recurse -Filter "B00*_manifest.csv" -ErrorAction SilentlyContinue |
    Where-Object { $_.FullName -notmatch "node_modules|venv" }

$serials = @()
foreach ($f in $files) {
    Write-Host "Reading $($f.FullName)" -ForegroundColor Cyan
    $serials += Import-Csv $f.FullName | ForEach-Object { $_.serial }
}

if ($serials.Count -eq 0) {
    Write-Host "No manifest files found. Send me this message." -ForegroundColor Red
    return
}
Write-Host "Found $($serials.Count) pack serials" -ForegroundColor Cyan

$hotspots = @(
    @{ city = "Siliguri";   lat = 26.7271; lng = 88.6393; count = 25 },
    @{ city = "Guwahati";   lat = 26.1445; lng = 91.7362; count = 22 },
    @{ city = "Kolkata";    lat = 22.5726; lng = 88.3639; count = 19 },
    @{ city = "Jalpaiguri"; lat = 26.5167; lng = 88.7333; count = 12 },
    @{ city = "Patna";      lat = 25.5941; lng = 85.1376; count = 8 },
    @{ city = "Lucknow";    lat = 26.8467; lng = 80.9462; count = 5 },
    @{ city = "Mumbai";     lat = 19.0760; lng = 72.8777; count = 3 }
)

$notes = @(
    "Price higher than MRP",
    "Tablets look different from usual",
    "Packaging spelling wrong",
    "Seal already scratched",
    "Sold without bill",
    "Batch number not readable"
)

$i = 0
$ok = 0
$fail = 0
$firstError = $null

foreach ($spot in $hotspots) {
    for ($n = 1; $n -le $spot.count; $n++) {
        $serial = $serials[$i % $serials.Count]
        $note = $notes[$n % $notes.Count]
        $i++
        try {
            Invoke-RestMethod -Uri "$base/reports" -Method Post -Body @{ serial = $serial; city = $spot.city; lat = $spot.lat; lng = $spot.lng; note = $note } | Out-Null
            $ok++
        } catch {
            $fail++
            if (-not $firstError) { $firstError = $_.Exception.Message }
        }
    }
    Write-Host "Done $($spot.count) reports for $($spot.city)" -ForegroundColor Green
}

Write-Host ""
Write-Host "Saved: $ok   Failed: $fail" -ForegroundColor Cyan
if ($firstError) { Write-Host "First error: $firstError" -ForegroundColor Red }