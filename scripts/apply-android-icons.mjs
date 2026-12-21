import fs from 'fs';
import path from 'path';

const rootDir = process.cwd();
const androidResDir = path.join(rootDir, 'android', 'app', 'src', 'main', 'res');
const manifestPath = path.join(rootDir, 'android', 'app', 'src', 'main', 'AndroidManifest.xml');

if (!fs.existsSync(androidResDir)) {
  console.log('Android res directory not found yet. Run "npx cap add android" first.');
  process.exit(0);
}

// 1. Remove mipmap-anydpi-v26 so Android 8+ uses our custom PNG launcher icons instead of Capacitor's default vector icon
const anyDpiDir = path.join(androidResDir, 'mipmap-anydpi-v26');
if (fs.existsSync(anyDpiDir)) {
  fs.rmSync(anyDpiDir, { recursive: true, force: true });
  console.log('Removed mipmap-anydpi-v26 override folder so custom PNG launcher icon is used.');
}

// 2. Copy pre-sized icons into mipmap-mdpi, mipmap-hdpi, mipmap-xhdpi, mipmap-xxhdpi, mipmap-xxxhdpi
const densities = [
  { folder: 'mipmap-mdpi', file: 'mdpi.png' },
  { folder: 'mipmap-hdpi', file: 'hdpi.png' },
  { folder: 'mipmap-xhdpi', file: 'xhdpi.png' },
  { folder: 'mipmap-xxhdpi', file: 'xxhdpi.png' },
  { folder: 'mipmap-xxxhdpi', file: 'xxxhdpi.png' },
];

const fallbackIcon = path.join(rootDir, 'public', 'icon-512.png');

for (const { folder, file } of densities) {
  const targetFolder = path.join(androidResDir, folder);
  fs.mkdirSync(targetFolder, { recursive: true });

  const candidate = path.join(rootDir, 'public', 'android-icons', file);
  const srcIcon = fs.existsSync(candidate) ? candidate : fallbackIcon;

  if (fs.existsSync(srcIcon)) {
    fs.copyFileSync(srcIcon, path.join(targetFolder, 'ic_launcher.png'));
    fs.copyFileSync(srcIcon, path.join(targetFolder, 'ic_launcher_round.png'));
    fs.copyFileSync(srcIcon, path.join(targetFolder, 'ic_launcher_foreground.png'));
    console.log(`Updated Android launcher icons in ${folder}`);
  }
}

// 3. Ensure AndroidManifest.xml enables cleartext Wi-Fi LAN traffic & Wi-Fi network state permissions
if (fs.existsSync(manifestPath)) {
  let xml = fs.readFileSync(manifestPath, 'utf8');
  if (!xml.includes('android:usesCleartextTraffic="true"')) {
    xml = xml.replace('<application', '<application android:usesCleartextTraffic="true"');
  }
  if (!xml.includes('android.permission.ACCESS_WIFI_STATE')) {
    xml = xml.replace(
      '</manifest>',
      '    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />\n    <uses-permission android:name="android.permission.ACCESS_WIFI_STATE" />\n</manifest>'
    );
  }
  fs.writeFileSync(manifestPath, xml, 'utf8');
  console.log('Updated AndroidManifest.xml with cleartext LAN & Wi-Fi permissions.');
}

// 4. Patch MainActivity.java so Android Hardware / Gesture Back button routes into our WebView back handler
// (opening Settings/Pause & Save in-game or returning from Lobby -> Home Hub instead of minimizing the app)
function findMainActivityJava(dir) {
  if (!fs.existsSync(dir)) return null;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const found = findMainActivityJava(fullPath);
      if (found) return found;
    } else if (entry.name === 'MainActivity.java') {
      return fullPath;
    }
  }
  return null;
}

const javaSrcDir = path.join(rootDir, 'android', 'app', 'src', 'main', 'java');
const mainActivityPath = findMainActivityJava(javaSrcDir);
if (mainActivityPath) {
  const existingSource = fs.readFileSync(mainActivityPath, 'utf8');
  const pkgMatch = existingSource.match(/package\s+([a-zA-Z0-9_.]+)\s*;/);
  if (pkgMatch && !existingSource.includes('__handleHardwareBack')) {
    const packageName = pkgMatch[1];
    const patchedJava = `package ${packageName};

import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (getBridge() != null && getBridge().getWebView() != null) {
                    final WebView webView = getBridge().getWebView();
                    webView.evaluateJavascript(
                        "(function(){ return window.__handleHardwareBack ? window.__handleHardwareBack() : 'ALLOW_EXIT'; })()",
                        value -> {
                            if (value == null || !value.contains("CONSUMED")) {
                                if (webView.canGoBack()) {
                                    webView.goBack();
                                } else {
                                    moveTaskToBack(true);
                                }
                            }
                        }
                    );
                } else {
                    moveTaskToBack(true);
                }
            }
        });
    }
}
`;
    fs.writeFileSync(mainActivityPath, patchedJava, 'utf8');
    console.log(`Patched ${mainActivityPath} with custom Android Back Button handler.`);
  }
}

