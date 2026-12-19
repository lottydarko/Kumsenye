/**
 * The vertex stage, with a game colour hook (`USE_COLOR_MODIFIER`) spliced in
 * where given. See SplatColorModifier.
 */
export declare function splatVertexGLSL(colorModifier?: string): string;
export declare const SPLAT_FRAGMENT_GLSL = "\nprecision highp float;\n\nin mediump vec2 gaussianUV;\nin mediump vec4 gaussianColor;\n\nlayout(location = 0) out highp vec4 fragColor;\n\n#ifdef DEPTH_ONLY\n// SplatQuality.depthWriteAlpha: the alpha at which a fragment writes depth.\nuniform float uDepthAlpha;\n#endif\n\nconst float EXP4 = exp(-4.0);\nconst float INV_EXP4 = 1.0 / (1.0 - EXP4);\n\n// exp(-4x) rescaled to hit exactly 0 at the quad edge (x = 1).\nfloat normExp(float x) {\n    return (exp(x * -4.0) - EXP4) * INV_EXP4;\n}\n\nvoid main(void) {\n    mediump float A = dot(gaussianUV, gaussianUV);\n    if (A > 1.0) {\n        discard;\n    }\n    mediump float alpha = normExp(A) * gaussianColor.a;\n    #ifdef DEPTH_ONLY\n    if (alpha < uDepthAlpha) {\n        discard;\n    }\n    fragColor = vec4(0.0);\n    #else\n    if (alpha < 1.0 / 255.0) {\n        discard;\n    }\n    // Premultiplied.\n    fragColor = vec4(gaussianColor.rgb * alpha, alpha);\n    #endif\n}\n";
