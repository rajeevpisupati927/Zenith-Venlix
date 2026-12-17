#include <android/log.h>
#include <jni.h>

#include <algorithm>
#include <cstring>
#include <mutex>
#include <string>
#include <vector>

#include "llama.h"

#define LOG_TAG "SwasthyaLlamaJNI"
#define LOGI(...) __android_log_print(ANDROID_LOG_INFO, LOG_TAG, __VA_ARGS__)
#define LOGE(...) __android_log_print(ANDROID_LOG_ERROR, LOG_TAG, __VA_ARGS__)

namespace {

struct LlamaState {
    llama_model * model = nullptr;
    llama_context * ctx = nullptr;
    const llama_vocab * vocab = nullptr;
    std::mutex mu;
};

static std::mutex g_init_mu;
static std::mutex g_log_mu;
static std::string g_last_error;

static void android_llama_log(enum ggml_log_level level, const char * text, void * /* user_data */) {
    if (!text) return;
    if (level >= GGML_LOG_LEVEL_ERROR) {
        LOGE("%s", text);
        std::lock_guard<std::mutex> lock(g_log_mu);
        if (g_last_error.size() < 2048) {
            g_last_error += text;
        }
    }
}

static void throw_java_exception(JNIEnv * env, const char * class_name, const std::string & msg) {
    jclass cls = env->FindClass(class_name);
    if (cls) {
        env->ThrowNew(cls, msg.c_str());
    }
}

static std::string sanitize_utf8(const std::string & s) {
    std::string out;
    out.reserve(s.size());
    size_t i = 0;
    const size_t n = s.size();
    while (i < n) {
        const unsigned char c = static_cast<unsigned char>(s[i]);
        size_t seq_len = 0;
        if (c < 0x80) {
            if (c != 0) out.push_back(static_cast<char>(c));
            i += 1;
            continue;
        } else if ((c & 0xE0) == 0xC0) {
            seq_len = 2;
        } else if ((c & 0xF0) == 0xE0) {
            seq_len = 3;
        } else if ((c & 0xF8) == 0xF0) {
            seq_len = 4;
        } else {
            i += 1;
            continue;
        }
        if (i + seq_len > n) {
            break;
        }
        bool valid = true;
        for (size_t k = 1; k < seq_len; ++k) {
            if ((static_cast<unsigned char>(s[i + k]) & 0xC0) != 0x80) {
                valid = false;
                break;
            }
        }
        if (valid) {
            out.append(s, i, seq_len);
            i += seq_len;
        } else {
            i += 1;
        }
    }
    return out;
}

static std::string build_chatml_fallback(const std::string & system_prompt, const std::string & user_prompt) {
    return "<|im_start|>system\n" + system_prompt + "<|im_end|>\n"
         + "<|im_start|>user\n" + user_prompt + "<|im_end|>\n"
         + "<|im_start|>assistant\n";
}

}  // namespace

extern "C" {

JNIEXPORT jlong JNICALL
Java_org_chandrapuri_swasthyasaathi_ai_LlamaBridge_nativeInit(
    JNIEnv * env,
    jclass /* clazz */,
    jstring j_model_path,
    jint n_ctx,
    jint n_threads
) {
    if (!j_model_path) {
        throw_java_exception(env, "java/lang/IllegalArgumentException", "Model path must not be null");
        return 0;
    }

    const char * raw_path = env->GetStringUTFChars(j_model_path, nullptr);
    if (!raw_path) {
        throw_java_exception(env, "java/lang/IllegalStateException", "Failed to read model path string");
        return 0;
    }
    std::string model_path(raw_path);
    env->ReleaseStringUTFChars(j_model_path, raw_path);

    std::lock_guard<std::mutex> init_lock(g_init_mu);
    {
        std::lock_guard<std::mutex> log_lock(g_log_mu);
        g_last_error.clear();
    }

    llama_log_set(android_llama_log, nullptr);
    llama_backend_init();

    llama_model_params mparams = llama_model_default_params();
    mparams.n_gpu_layers = 0;

    llama_model * model = llama_model_load_from_file(model_path.c_str(), mparams);
    if (!model) {
        std::string details;
        {
            std::lock_guard<std::mutex> log_lock(g_log_mu);
            details = g_last_error;
        }
        throw_java_exception(
            env,
            "java/lang/IllegalStateException",
            "Failed to load GGUF model at " + model_path + (details.empty() ? "" : ": " + details)
        );
        return 0;
    }

    const int safe_ctx = std::max(512, static_cast<int>(n_ctx));
    const int safe_threads = std::max(1, std::min(6, static_cast<int>(n_threads)));

    llama_context_params cparams = llama_context_default_params();
    cparams.n_ctx = static_cast<uint32_t>(safe_ctx);
    cparams.n_batch = static_cast<uint32_t>(std::min(512, safe_ctx));
    cparams.n_ubatch = static_cast<uint32_t>(std::min(256, safe_ctx));
    cparams.n_threads = safe_threads;
    cparams.n_threads_batch = safe_threads;

    llama_context * ctx = llama_init_from_model(model, cparams);
    if (!ctx) {
        llama_model_free(model);
        std::string details;
        {
            std::lock_guard<std::mutex> log_lock(g_log_mu);
            details = g_last_error;
        }
        throw_java_exception(
            env,
            "java/lang/IllegalStateException",
            "Failed to allocate llama_context (insufficient RAM?)" + (details.empty() ? "" : ": " + details)
        );
        return 0;
    }

    auto * state = new LlamaState();
    state->model = model;
    state->ctx = ctx;
    state->vocab = llama_model_get_vocab(model);
    LOGI("Loaded GGUF model cleanly: n_ctx=%d n_threads=%d mmap=%d",
         safe_ctx, safe_threads, llama_supports_mmap() ? 1 : 0);
    return reinterpret_cast<jlong>(state);
}

JNIEXPORT jbyteArray JNICALL
Java_org_chandrapuri_swasthyasaathi_ai_LlamaBridge_nativeGenerate(
    JNIEnv * env,
    jclass /* clazz */,
    jlong handle,
    jstring j_system_prompt,
    jstring j_user_prompt,
    jint max_tokens
) {
    if (handle == 0) {
        throw_java_exception(env, "java/lang/IllegalStateException", "Llama model handle is closed");
        return nullptr;
    }
    auto * state = reinterpret_cast<LlamaState *>(handle);
    if (!state->model || !state->ctx || !state->vocab) {
        throw_java_exception(env, "java/lang/IllegalStateException", "Llama state is uninitialized");
        return nullptr;
    }

    const char * raw_sys = j_system_prompt ? env->GetStringUTFChars(j_system_prompt, nullptr) : "";
    const char * raw_usr = j_user_prompt ? env->GetStringUTFChars(j_user_prompt, nullptr) : "";
    std::string sys_prompt(raw_sys ? raw_sys : "");
    std::string usr_prompt(raw_usr ? raw_usr : "");
    if (j_system_prompt && raw_sys) env->ReleaseStringUTFChars(j_system_prompt, raw_sys);
    if (j_user_prompt && raw_usr) env->ReleaseStringUTFChars(j_user_prompt, raw_usr);

    std::lock_guard<std::mutex> lock(state->mu);

    // Clear KV cache so every clinical question runs deterministically in isolation.
    llama_memory_clear(llama_get_memory(state->ctx), true);

    std::string prompt;
    const char * tmpl = llama_model_chat_template(state->model, nullptr);
    if (tmpl && tmpl[0] != '\0') {
        llama_chat_message chat[2] = {
            {"system", sys_prompt.c_str()},
            {"user", usr_prompt.c_str()}
        };
        int32_t needed = llama_chat_apply_template(tmpl, chat, 2, true, nullptr, 0);
        if (needed > 0) {
            std::vector<char> buf(static_cast<size_t>(needed) + 1);
            int32_t written = llama_chat_apply_template(
                tmpl, chat, 2, true, buf.data(), static_cast<int32_t>(buf.size())
            );
            if (written > 0 && written <= static_cast<int32_t>(buf.size())) {
                prompt.assign(buf.data(), static_cast<size_t>(written));
            }
        }
    }
    if (prompt.empty()) {
        prompt = build_chatml_fallback(sys_prompt, usr_prompt);
    }

    int32_t n_prompt = -llama_tokenize(
        state->vocab,
        prompt.c_str(),
        static_cast<int32_t>(prompt.size()),
        nullptr,
        0,
        true,
        true
    );
    if (n_prompt <= 0) {
        throw_java_exception(env, "java/lang/IllegalStateException", "Failed to tokenize chat prompt");
        return nullptr;
    }

    const int32_t ctx_limit = static_cast<int32_t>(llama_n_ctx(state->ctx));
    const int32_t gen_budget = std::max(1, std::min(160, static_cast<int>(max_tokens)));
    if (n_prompt >= ctx_limit - 8) {
        n_prompt = ctx_limit - 8;
    }

    std::vector<llama_token> tokens(static_cast<size_t>(n_prompt));
    int32_t tok_rc = llama_tokenize(
        state->vocab,
        prompt.c_str(),
        static_cast<int32_t>(prompt.size()),
        tokens.data(),
        static_cast<int32_t>(tokens.size()),
        true,
        true
    );
    if (tok_rc < 0) {
        throw_java_exception(env, "java/lang/IllegalStateException", "Failed to fill prompt token buffer");
        return nullptr;
    }
    tokens.resize(static_cast<size_t>(tok_rc));

    llama_batch_ext * batch = llama_batch_ext_init(state->ctx);
    if (!batch) {
        throw_java_exception(env, "java/lang/IllegalStateException", "Failed to allocate llama_batch_ext");
        return nullptr;
    }

    const int32_t batch_cap = std::max<int32_t>(64, static_cast<int32_t>(llama_n_batch(state->ctx)));
    llama_pos cur_pos = 0;

    // Decode prompt in n_batch slices.
    for (size_t offset = 0; offset < tokens.size(); offset += static_cast<size_t>(batch_cap)) {
        const size_t chunk = std::min(tokens.size() - offset, static_cast<size_t>(batch_cap));
        llama_batch_ext_clear(batch);
        for (size_t i = 0; i < chunk; ++i) {
            const int32_t idx = llama_batch_ext_add_token(batch, 0, tokens[offset + i]);
            const llama_pos p = cur_pos++;
            llama_batch_ext_set_pos(batch, idx, &p);
        }
        const bool is_last_chunk = (offset + chunk) == tokens.size();
        if (is_last_chunk) {
            llama_batch_ext_set_output_logits(batch, static_cast<int32_t>(chunk) - 1, true);
        }
        int32_t rc = llama_process(state->ctx, LLAMA_PROCESS_TYPE_DECODE, batch);
        if (rc != 0) {
            llama_batch_ext_free(batch);
            throw_java_exception(
                env,
                "java/lang/IllegalStateException",
                "llama_process prompt decode failed with code " + std::to_string(rc)
            );
            return nullptr;
        }
    }

    llama_sampler * smpl = llama_sampler_chain_init(llama_sampler_chain_default_params());
    llama_sampler_chain_add(smpl, llama_sampler_init_greedy());

    std::string response;
    for (int step = 0; step < gen_budget; ++step) {
        if (cur_pos >= ctx_limit) {
            break;
        }
        const llama_token next_tok = llama_sampler_sample(smpl, state->ctx, -1);
        if (llama_vocab_is_eog(state->vocab, next_tok)) {
            break;
        }

        char piece_buf[256];
        const int32_t piece_len = llama_token_to_piece(
            state->vocab, next_tok, piece_buf, sizeof(piece_buf), 0, true
        );
        if (piece_len > 0) {
            response.append(piece_buf, static_cast<size_t>(piece_len));
        }

        // Stop if Qwen accidentally outputs ChatML closing marker as literal text.
        if (response.find("<|im_end|>") != std::string::npos) {
            response = response.substr(0, response.find("<|im_end|>"));
            break;
        }

        llama_batch_ext_clear(batch);
        const int32_t idx = llama_batch_ext_add_token(batch, 0, next_tok);
        const llama_pos p = cur_pos++;
        llama_batch_ext_set_pos(batch, idx, &p);
        llama_batch_ext_set_output_logits(batch, idx, true);

        int32_t rc = llama_process(state->ctx, LLAMA_PROCESS_TYPE_DECODE, batch);
        if (rc != 0) {
            break;
        }
    }

    llama_sampler_free(smpl);
    llama_batch_ext_free(batch);

    const std::string clean = sanitize_utf8(response);
    const jsize len = static_cast<jsize>(clean.size());
    jbyteArray arr = env->NewByteArray(len);
    if (arr && len > 0) {
        env->SetByteArrayRegion(arr, 0, len, reinterpret_cast<const jbyte *>(clean.data()));
    }
    return arr;
}

JNIEXPORT void JNICALL
Java_org_chandrapuri_swasthyasaathi_ai_LlamaBridge_nativeFree(
    JNIEnv * /* env */,
    jclass /* clazz */,
    jlong handle
) {
    if (handle == 0) return;
    auto * state = reinterpret_cast<LlamaState *>(handle);
    if (state->ctx) {
        llama_free(state->ctx);
        state->ctx = nullptr;
    }
    if (state->model) {
        llama_model_free(state->model);
        state->model = nullptr;
    }
    delete state;
}

JNIEXPORT jstring JNICALL
Java_org_chandrapuri_swasthyasaathi_ai_LlamaBridge_nativeSystemInfo(
    JNIEnv * env,
    jclass /* clazz */
) {
    std::string info = std::string("llama.cpp android-arm64 mmap=")
        + (llama_supports_mmap() ? "1" : "0");
    return env->NewStringUTF(info.c_str());
}

}  // extern "C"
