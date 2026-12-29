package in.aarogya.app;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.util.Base64;
import androidx.core.content.FileProvider;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;

/** Opens a PDF kept in the app with the phone's own viewer. The copy it needs is deleted when the app starts again. */
@CapacitorPlugin(name = "Papers")
public class Papers extends Plugin {
    private File copy() {
        return new File(getContext().getCacheDir(), "original.pdf");
    }

    @Override
    public void load() {
        copy().delete();
    }

    @PluginMethod
    public void open(PluginCall call) {
        try {
            try (FileOutputStream out = new FileOutputStream(copy())) {
                out.write(Base64.decode(call.getString("data", ""), Base64.DEFAULT));
            }
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", copy());
            getActivity().startActivity(new Intent(Intent.ACTION_VIEW).setDataAndType(uri, call.getString("type", "application/pdf")).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
            call.resolve();
        } catch (IOException | ActivityNotFoundException | IllegalArgumentException e) {
            call.reject("cannot open");
        }
    }

    @PluginMethod
    public void clear(PluginCall call) {
        copy().delete();
        call.resolve();
    }
}
