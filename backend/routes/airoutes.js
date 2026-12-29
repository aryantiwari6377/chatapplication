import express from "express";
import dotenv from "dotenv";
import { handleAiQuery } from "../controllers/aifeature/aiapi.js";

dotenv.config();

const router = express.Router();

router.post('/handlequery', handleAiQuery);


export default router;